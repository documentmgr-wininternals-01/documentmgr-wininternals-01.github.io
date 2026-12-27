# CHAPTER FIVE

# WINDOWS AND THE PROTECTED SUBSYSTEMS

During Windows NT's development, the trade press variously referred to it as a chameleon operating system, as the mother of all operating systems, and once as a many-headed Hydra. Its protected subsystems, and specifically its environment subsystems, were the reason for these whimsical nicknames.

As evidenced by the name Windows NT, a 32-bit version of Windows supplies the NT executive's user interface. To a user, Windows NT looks like Windows on MS-DOS. To a programmer, however, Windows NT adopts several personas.

The idea that one operating system can run different types of programs is not new. Windows NT borrowed the idea from the Mach operating system, which was designed to support different, incompatible versions of UNIX application programming interfaces (APIs) within the same operating system. Mach accomplished this by implementing the different API environments as user-mode server processes. Windows NT uses the same approach to achieve different goals.

From the beginning of Windows NT's development, its designers focused on extending existing Microsoft APIs, not replacing them, so that existing applications could continue to run as new applications were developed. The most important result of this effort is a new 32-bit Windows interface called the Win32 API. The Win32 API allows applications to take advantage of sophisticated operating system capabilities that were not available in the 16-bit Windows API. In addition to running Win32 applications, however, Windows NT runs existing MS-DOS and 16-bit Windows applications as well as many OS/2 and all POSIX-conformant (IEEE 1003.I) applications.

To achieve this flexibility, the NT executive is necessarily rather generic. It handles low-level process and thread creation, thread scheduling, memory management, interrupt handling, and I/O while relying on user-mode servers to provide the niceties of a graphical user interface and the other features that applications and users expect. Using NT system services as a base, separate user-mode servers implement Win32, 16-bit Windows, MS-DOS, POSIX, and OS/2 APIs. Any number of these APIs and application execution environments can coexist in Windows NT.

The servers that provide API environments are called protected subsystems and, specifically, environment subsystems. Although each subsystem had different, and sometimes many, designers, the overall client/server approach and the first two environment subsystems (rudimentary versions of OS/2 and POSIX) were designed by Steve Wood and Mark Lucovsky. The general goals they established for the Windows NT environment subsystems are these:

Make each subsystem robust so that client applications cannot negatively affect one another or the subsystem as a whole. Also ensure that one subsystem cannot arbitrarily influence another subsystem or its client applications.
- Ensure that the performance of each environment compares favorably with the performance of the operating system it emulates. For example, 16-bit Windows applications must run as fast on Windows NT as they do on 16-bit Windows. Similarly, the execution of MS-DOS applications on Windows NT must compare favorably with their execution on a native MS-DOS system.
- Ensure that each subsystem meets U.S. government requirements for a secure operating system environment. This includes fully shielding each process's memory from other processes and controlling each client process's access to subsystem resources and to the resources of other clients.
- Allow the subsystems to interoperate when users would expect them to. For example, 16-bit and 32-bit Windows applications should be able to pass data to one another via the Clipboard or to communicate by using dynamic data exchange (DDE) or object linking and embedding (OLE). A single character-mode command interpreter should execute MS-DOS, OS/2, or POSIX programs and allow I/O redirection between them, when appropriate. Character-mode applications of all types should be able to send their output to standard I/O and have the system automatically display it in a window.

This chapter does not describe each subsystem in detail. Instead, it focuses on the Win32 environment, the 16-bit Windows environment, and the MS-DOS environment. The Win32 environment subsystem is a crucial component of Windows NT and provides the system's user and programming interface. The 16-bit Windows and MS-DOS environments are important for compatibility with existing applications.

The first section of this chapter describes Windows NT's client/server model and how it was selected. The second section examines the ways in which the subsystems interact, and the third section focuses on the Win32 subsystem. A section on the MS-DOS and 16-bit Windows environments follows, and a discussion of the system's message-passing facility closes the chapter.

## 5.1 Protected Subsystems Overview

Windows NT's protected subsystems are user-mode server processes created by Windows NT when the operating system is booted. Once created, they run continually, responding to messages sent to them from application processes and from other subsystems. Whereas the environment subsystems implement operating system APIs, another type of subsystem, called an integral subsystem, performs necessary operating system tasks. Much of Windows NT's security system is implemented as an integral subsystem, and network servers can also be implemented as integral subsystems.$^{1}$

Each protected subsystem does its work in user mode, calling NT executive system services for kernel-mode operating system support. Network servers can run either in user mode or in kernel mode, depending on how they are designed. The Windows NT subsystems are shown in Figure 5-1 on the next page.

Subsystems communicate by passing messages to one another. When a user application calls an API routine, for example, the environment subsystem providing the routine receives a message and implements it by calling NT system services or by passing messages to other subsystems. When finished, the environment subsystem sends a message containing the return values back to the application. The message passing and other activities of the protected subsystems are invisible to the user.

The glue that holds the Windows NT client/server model together is known as the local procedure call (LPC) facility. It is a message-passing facility through which clients make requests of servers and servers reply. LPC is a locally optimized version of a more general message-passing facility called remote procedure call (RPC), which is used for communication among client and server processes residing on different computers in a network.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. Network servers can be implemented either as integral subsystems or as drivers. The built-in Windows NT server is implemented as a loadable driver, but future network servers can be created as subsystems.</span></small>

![](images/page_143_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph Environment Subsystems
    POSIX_Subsystem["POSIX Subsystem"]
    OS_2_Subsystem["OS/2 Subsystem"]
    Windows_Subsystem["16-Bit Windows Subsystem"]
    MS_DOS_Subsystem["MS-DOS Subsystem"]
  end

  subgraph Integral Subsystems
    Security_Subsystem["Security Subsystem"]
    Network_Server["Network Server"]
  end

  User_Mode["User Mode"]
  Kernel_Mode["Kernel Mode"]

  %% Connections from Interface to Main System
  POSIX_Subsystem --> Security_Subsystem
  OS_2_Subsystem --> Security_Subsystem
  Windows_Subsystem --> Security_Subsystem
  MS_DOS_Subsystem --> Security_Subsystem
  Security_Subsystem --> Win32_Subsystem

  %% Connections from Interface to Kernel Mode
  Network_Server --> Security_Subsystem
  Security_Subsystem --> Win32_Subsystem

  %% Connections from Interface to User Mode
  Win32_Subsystem --> User_Mode
  Win32_Subsystem --> Kernel_Mode
```
</details>

Figure 5-1. Windows NT's Protected Subsystems

The LPC facility supplies several ways to pass data between clients and servers: one used to send short messages, another used to send long messages, and a third that is optimized for use by the Win32 subsystem. Each subsystem establishes a port—a communication channel through which other processes can communicate with the subsystem. Ports are implemented as NT executive objects.

This section examines Windows NT's client/server model from a primarily historical perspective—that is, how the model evolved during the early phases of designing Windows NT. The first subsection focuses on how the client/server model helps Windows NT achieve its design goals. The second subsection addresses a major consideration when using a client/server model: system performance.

## 5.1.1 Why Use a Client Server Model?

Implementing portions of the operating system in user-mode servers is a significant part of Windows NT's design and thus has far-reaching implications for how the system works. Although the client server approach is not unique to operating system design, it does break with long-standing tradition. Until relatively recently, most operating systems were structured around either a monolithic or a layered model. In both of these models, the operating system runs in a privileged processor mode or perhaps more than one privileged mode that distinguishes the operating system from nonprivileged application code. Furthermore, in a monolithic or layered model no part of the operating system runs in a process of its own. Instead, the operating system creates user-mode processes to run applications, and the operating system code executes on behalf of these applications when they call system services or when external interrupts occur.

In contrast, Windows NT is composed of two parts: a traditional operating system portion and a set of user-mode "applications" that perform operating system tasks. The "applications" are Windows NT's protected subsystems. Like ordinary applications, they execute within a process with a private address space. The NT executive's kernel component schedules their threads on processors exactly as it does for other applications.

Windows NT uses protected subsystems to meet the following goals:

- To provide multiple application programming interfaces (APIs) while keeping the base operating system code (the NT executive simple and maintainable
- To shield the base operating system from changes in or extensions to the provided APIs
To consolidate the global data required by each API and, at the same time, separate the global data required by one API from that required by other APIs
- To protect each API environment from applications and from each other and to protect the base operating system from the different environments
- To allow the operating system to be extended with new APIs in the future

The first item in this list, providing multiple APIs, was an important goal for Windows NT, and it posed a dilemma for which a solution was not immediately obvious. This subsection chronicles the debate that ensued over how this goal could be achieved and documents why the client/server model was selected.

## 5.1.1.1 Providing Multiple Environments

As discussed in Chapter I, “The Mission,” the original market requirements for NT called for it to supply primarily OS/2 and POSIX programming interfaces and to allow other APIs to be added in the future. This was the assumption the team members made when they set out to design a structure for NT (as the system was called in 1988).

When first examining this issue in 1988, the team soon realized that it wasn't enough merely to implement multiple APIs because APIs do not exist in a vacuum. For example, an OS/2 application that calls DosExecPgm() to create a process and run a program rightfully expects the routine to do its work and return the correct values. In addition, and this is the crux of the issue, the application also expects the routine to create a process that behaves exactly as it would on an OS/2 system. The same is true for Windows, MS-DOS, and POSIX applications; that is, the API routine and its underlying execution environment must be wholly compatible with the application's native environment. Each native operating system has a different process structure, different memory management, different exception and error handling, different resource protection mechanisms, and different semantics for file access and I/O. How do you supply an execution environment that is compatible with several different operating systems? This was the great challenge in designing Windows NT.

The team started by examining the OS/2 and POSIX APIs and trying to select a structure for NT that could accommodate both. An additional goal was to ensure that the system could also provide other, as yet unknown, APIs for future extensibility. (Windows and MS-DOS APIs, of course, were obvious choices.)

The first idea centered around making NT a standard layered operating system that presented one selected API as native system services. The OS/2 API was the first choice at that time. POSIX and other future environments would exist as runtime interfaces that called the OS/2-like services to do their work. (See Figure 5-2.)

As this option came under increasing scrutiny, it became clear that the behavior of nearly all the OS/2 API routines was sufficiently different from the behavior of the POSIX routines that the OS/2 API routines would need to change. For example, OS/2's process creation routine DosExecPgm() would need to support the option of copying an address space from a parent to a child process. (The routine's normal behavior initializes the child process's memory with an executable image.) More inconvenient, however, was the fact that the OS/2 and POSIX semantics could not be separated cleanly from one another or from NT. For example, if a multithreaded OS/2 application accidentally called the routine DosExecPgm() and specified a POSIX option, the operating system could fail because NT would not expect a POSIX process to have more than one thread. This first design option was subsequently rejected because it could not guarantee a robust, maintainable, or extensible operating system.

![](images/page_146_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["POSIX Application\nPOSIX DLL"] -->|"fork"| A
  B["OS/2 Application"] -->|"DosExecPgm"| C["OS/2 API (plus extensions)"]
  D["User Mode"] -.-> C
  E["Kernel Mode"] -.-> C
  C --> F["NT"]
```
</details>

Figure 5-2. Implementing Multiple APIs (Option 1)

The second design option was to make NT a dual-API system, placing both OS/2 and POSIX APIs directly in NT, running in kernel mode, as illustrated in Figure 5-3.

![](images/page_146_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["POSIX Application"] -->|"fork"| B["POSIX API"]
  C["OS/2 Application"] -->|"DosExecPgm"| D["OS/2 API"]
  B -.-> E["NT"]
  D -.-> E
```
</details>

Figure 5-3. Implementing Multiple API Layers (Option 2)

With this option, the API layers would not manage global data or track the state of processes, memory, and so on but would simply call the NT layer, which would implement a generic operating system environment that supported both OS/2 and POSIX semantics.

As this idea was examined in detail, it became apparent that it was only a tiny improvement over the previous option. Although it would be impossible for a user-mode program to call NT with dangerous parameters, NT would still need to support two incompatible application execution environments. For example, the process creation routine would need to implement both OS/2 and POSIX semantics, using a flag that indicated which type of process the caller wanted to create. Similarly, when a process terminated, NT would need to determine whether it was an OS/2 process created by using the EXEC\_SYNC option. If so, its process identifier could be reused by another process. If it were a POSIX process and if its parent were not the initial process, NT would send it a POSIX-style signal; if the process were a session group leader, the executive would generate a hangup signal to all members of the session group using the same controlling terminal and would possibly free the controlling terminal, and so on, and so on, and so on. A complicated mess.

Process structure wasn't the only area of difficulty, however. Problems arose as a result of subtle differences between OS/2 and POSIX in many areas, including timers, time-of-day format, file locks, pipes, exception handling, and others. To support these differences, each process and thread in the system would need to carry around baggage identifying its characteristics and pointing to special tables to keep track of possible combinations and actions. Simple functions, such as waiting for a child process (common to both OS/2 and POSIX), would be difficult to implement because NT would need to manage two slightly different cases (not to mention future ones). As Mark Lucovsky aptly stated, “The list of ‘chicken wire’ and ‘voodoo’ interfaces required by this design threatened the goals of extensibility and maintainability.” Indeed, supporting Windows and MS-DOS applications as well as OS/2 and POSIX applications using this structure would have been well-nigh impossible.

The system designers had to explore some new alternatives. What they needed was a way to separate the basic mechanisms of process and memory management, exception handling, and so forth from the policies governing how these mechanisms were presented to application programs. In addition, the designers needed a way to separate the global data and policies required by the different API layers from NT in order to keep NT small and uncluttered.

The Mach operating system successfully solved some of these problems in the 1980s. It is a client/server implementation of UNIX that separates operating system mechanisms, such as memory management and thread scheduling, from the various UNIX (and non-UNIX) APIs its servers provide. The Windows NT designers borrowed from Mach and adapted its approach to their needs. The resulting design, with the critical addition of the 32-bit Windows subsystem, is shown in Figure 5-4.

The NT executive is a generic, all-purpose operating system. It supplies basic operating system mechanisms and allows the environment subsystems to establish policies and semantics for the applications they support. Each environment subsystem is a peer of the others and can call the native NT services it needs to create appropriate execution environments for its client applications.

![](images/page_148_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph Client Processes
  A["POSIX Application"] -->|POSIX API call| B["POSIX Subsystem"]
  C["Win32 Application"] -->|Win32 API call| D["Win32 Subsystem"]
  E["OS/2 Application"] -->|OS/2 API call| F["OS/2 Subsystem"]
  end

  subgraph Environment Subsystems (Server Processes)
  B -->|NT call| G["Native NT Services"]
  D -->|NT call| G
  F -->|NT call| G
  end

  subgraph User Mode
    H["Kernel Mode"]
  end

  G -.-> I["NT Executive"]
  F -.-> I
```
</details>

Figure 5-4. Windows NT Protected Subsystem Design

## 5.1.1.2 Memory Protection

Moving the APIs out of the NT executive resulted in a clean separation between the operating system “proper” and the semantics and policies required by the different APIs. An additional benefit of this structure is that it facilitates another of Windows NT’s important goals: to protect each API environment from user applications and to protect the NT executive from the environments.

The OS/2 and 16-bit Windows systems use a DLL model to implement their APIs. In that model, the API is provided in one or more shared DLLs that application programs link to and call as regular procedure calls. The system modifies the caller's executable image to point to the shared DLL segments at runtime. (See Figure 5-5.)

![](images/page_149_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Application 1"] --> B["Application 2"]
  B --> C["Application 3"]
  C --> D["DLL Shared Segments"]
```
</details>

Figure 5-5. DLL Model for APIs

Although the OS/2 and Windows systems implement DLLs differently, $^{2}$ the result is the same: Every application that links to the DLL can modify data that is in use by all applications. In Windows NT, such a scenario is unacceptable because two important requirements are robustness and security. An application program must not be able to negatively affect the operating system or other applications. For example, Windows code keeps track of how many windows are on the screen. If a user program were to overwrite that data, Windows could hang or become erratic, which could stop or even corrupt executing applications. Windows NT does not shun DLLs, but the way in which OS/2 and Windows use them illustrates the problem of code and data protection in an operating system. For an operating system to be fully secure, operating system code and data should not be accessible to user-mode applications.

Windows NT's client/server model goes a long way toward solving the problem of memory protection. Each protected subsystem runs in a process with a private address space. For an application to gain access to a subsystem, it must send a message. The server receives the message, validates all parameters, executes the required function, and returns the results to the caller. Using this procedure, the caller never gets direct access to the subsystem's address space. Any global data the subsystem maintains is accessible only to the subsystem.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. The Windows system maps a DLL once into a single address space that is accessible to all applications. OS/2 maps shared DLLs into each process's address space, but all processes share the same DLL data.</span></small>

At first glance, it might seem that an application running on Windows NT would need to be rewritten to pass messages to servers instead of calling API routines, but this is not the case. Applications still link to DLLs as before. Each DLL contains API entry points, called stubs, that package the caller's parameters into a message and send the message to the correct server. The server implements the API routine and then returns the results to the DLL code via the LPC facility. The DLL returns in the normal way to the application so that the message passing is invisible to the application programmer. Figure 5-6 illustrates this round-trip behavior with the Win32 subsystem. The mechanism works in the same way for the other protected subsystems.

Using this model, it is impossible for a Win32 application, for example, to corrupt the Win32 subsystem's global data and negatively affect other applications. Moreover, each subsystem is separate and thus protected from the other subsystems. Each subsystem can independently create and maintain data structures and establish any special semantics it requires for process structure, exception and error handling, I/O, and so on.

Furthermore, because the subsystems are user-mode applications, they cannot modify the NT executive's data structures or call internal operating system routines. The only way they can gain access to the NT executive is by calling system services. No complicated ring structure or other cumbersome protection mechanism is required. The client/server model enforces the separation between the subsystems and the kernel-mode portion of the system.

![](images/page_150_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  UserMode["User Mode"] --> SystemServices["System Services"]
  KernelMode["Kernel Mode"] --> SystemServices
  SystemServices --> UserMode
  SystemServices --> KernelMode
  subgraph NTExecutive["NT Executive"]
    direction TB
    ObjectManager["Object Manager"]
    SecurityReferenceMonitor["Security Reference Monitor"]
    ProcessManager["Process Manager"]
    LocalProcedureCallFacility["Local Procedure Call Facility"]
    VirtualMemoryManager["Virtual Memory Manager"]
    I/OManager["I/O Manager"]
  end
  UserMode -.-> SystemServices
  KernelMode -.-> SystemServices
  SystemServices -.-> UserMode
  UserMode -.-> KernelMode
```
</details>

Figure 5-6. Windows NT's DLL Model for APIs

A final benefit of using the client/server model is that any number of subsystems can run simultaneously, providing multiple API environments. Each subsystem is simply a user-mode process whose threads can be scheduled independently on a processor, improving parallelism in the system. With all these benefits, the client/server model appeared to be the right design for Windows NT.

## 5.1.2 Performance Considerations

The biggest worry the developers had in selecting the client/server model for Windows NT was performance. Calling an API routine or a system service on a traditional operating system generally requires less overhead than does calling an API routine in a client/server configuration.

Monolithic and layered operating systems implement their system services in the kernel-mode portion of the system. On such systems, when a user-mode thread calls a service, the hardware traps the thread and changes the processor mode to kernel-mode execution. The operating system then executes the service. When the service ends, the operating system switches the processor mode back to user mode and the thread resumes executing in application code. On most processors, this sequence is quite fast.

In Windows NT, however, when a Win32 application calls the Win32 API, the API routine is not implemented in the kernel-mode portion of the operating system. If you refer back to Figure 5-6, you'll see that the Win32 DLL calls an NT system service to send a message. The service sends a message to the server and then waits for the server to receive it, execute the service, and reply. For the server to get the message and execute it, a context switch must occur—that is, the NT executive must perform the following sequence:

1. Save the client thread's context (volatile machine state)
2. Select a server thread for execution and load the server thread's context
3. Execute the Win32 API routine using the server's thread
4. Save the server thread's context
5. Reload the client thread's context and process the results of the API routine

Depending on the hardware on which the operating system is based, a context switch adds processing overhead to a system trap. Given that, a thread that calls an API routine implemented in a server would theoretically take a performance hit each time it called the routine, as compared to calling an API routine implemented as a system trap. Because performance was considered crucial to Windows NT's success, the designers examined this issue carefully before proceeding.

Context switching, the process of saving one thread's machine state and loading another, is a relatively fixed-cost operation. Depending on the processor, certain optimizations can be performed, such as ordering the load and store operations intelligently and only loading and storing those portions of a thread's context that are required. Dave Cutler, who wrote the context-switching code for the MIPS processors, and Bryan Willman and Shie-Lin Tzong, who rewrote it for the Intel CISC processors, are all highly experienced in this task, so any optimizations that could be achieved in the software were achieved.

The system's message-passing facility is the other performance variable in a call from a client to a server and back. Steve Wood, who designed and implemented the LPC facility, created it with flexible options for the transmission of data. For example, the LPC facility provides a way to send short messages easily and a way to send longer messages efficiently. A third method of message passing was created specifically to optimize performance in the Win32 subsystem, an important goal because this subsystem processes all user input and generates all graphical output on Windows NT.

In addition to a flexible, optimized message-passing facility, the Windows NT developers established some “tricks” that reduce the number of interactions a client must make with a server:

- Using client-side DLLs to implement the API routines that don't use or modify global data
- Storing certain subsystem data in the executive, or caching subsystem data in the client-side DLL
- Batching client API calls and sending them to the server in a single message

The first strategy provides the biggest benefit of the three. As detailed previously, one major purpose for using the client/server model is to ensure that processes cannot modify the global data maintained by a particular environment. This data includes information such as the number of windows on the screen for the Win32 subsystem, handle translation tables for the POSIX or OS/2 subsystems, and environment-specific process or session IDs that all the subsystems maintain. Because this data resides in the subsystem's address space, a client must pass a message to gain access to this data.

When you examine the various APIs, however, you realize that API routines can be divided into two categories: those that use or change global data and those that don't. The API routines in the latter group need not call the subsystem. That is, they can be implemented directly in a private DLL, as shown in Figure 5-7. The DLL calls native NT services to do its work, avoiding context switching and message passing altogether.$^{3}$

Developers of the various Windows NT subsystems took pains to implement their most frequently used API routines in DLLs. Win32 API routines that get information about the executing thread or its process, for example, or even Win32 API routines that set process or thread characteristics are implemented in a Win32 DLL because they can call NT services to get the information they need without going to the Win32 server. A similar approach was adopted for the other environment subsystems, a strategy that places the performance of frequently used API routines within the same ballpark as API calls on layered or monolithic operating systems.

![](images/page_153_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph User Mode
    A["Win32 Application\nWin32 DLL"]
  end

  subgraph Kernel Mode
    B["Win32 Subsystem"]
  end

  subgraph System Services
    C["Object Manager"]
    D["Security Reference Monitor"]
    E["Process Manager"]
    F["Local Procedure Call Facility"]
    G["Virtual Memory Manager"]
    H["I/O Manager"]
  end

  A --> C
  A --> D
  A --> E
  A --> F
  A --> G
  A --> H

  C -.-> H
  D -.-> H
  E -.-> H
  F -.-> H
  G -.-> H
```
</details>

Figure 5-7. Implementing an API in a Client-Side DLL

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">3. The DLL code is actually shared among applications by the operating system, but it is protected with copy-on-write page protection. See Chapter 6, "The Virtual Memory Manager," for more information.</span></small>

Close examination revealed that most API routines do not require the use of global data and therefore do not require a call to the server. Those API routines that do require it tend to be operations that are infrequently used or are already “high-cost” services, such as creating a process or opening a file. The cost of context switching and message passing in these cases is not noticeable to a user.

The second and third client/server optimizations are slightly smaller in scope but are no less important. The second optimization stores subsystem data in the NT executive or caches it in the DLL. Drive letters, as mentioned in Chapter 3, “The Object Manager and Object Security,” are an example of subsystem data that is stored in the NT executive. Both MS-DOS and OS/2 require global symbols for the drive letters A, B, and C, as well as any others the user might create. To avoid calling the server each time an application refers to a drive, drive letters are created as NT named objects whose names are translated by the object manager into device destinations at runtime. Similarly, the Win32 subsystem caches global data in the application’s address space. For example, when an application draws an object, the Win32 subsystem keeps a copy of the object in the client-side DLL so that the DLL has the data it needs to execute more API routines without requesting information from the Win32 server.

The third optimization, devised by Chuck Whitmer, architect of the graphics portion of the Win32 subsystem, batches information in the client and sends it as a single message to the server. For example, the application might call several consecutive line-drawing routines; the DLL collects them into a batch, sending the calls to the server in a single message. Or the application might set the pen color; the DLL remembers that the pen color has changed and only transmits that information to the server the next time it draws something on the screen. Batching API calls or information in this way results in fewer large data transmissions between client and server and, thus, better performance for drawing operations.

The improved protection and robustness guaranteed by the use of the client/server model in Windows NT was important enough to the developers that they were willing to accept a 10-percent reduction in application execution speed compared to the speed of applications running on Windows 3.1. However, the performance enhancements listed here greatly reduce the number of API routines that actually call the server. Those that do are optimized using batching and caching techniques and a streamlined form of LPC (described in Section 5.5). With these techniques (and a few others) in use, only a handful of API calls carry significant overhead, and that overhead appears to fall well below the 10-percent mark.

## 5.2 Interacting with Windows NT Subsystems

Windows NT's environment subsystems not only interact with client applications when applications call API routines, the subsystems also interact with one another in predictable ways. Figure 5-8 illustrates some of the Windows NT protected subsystems and the typical interactions that occur among them.

In addition to other responsibilities, the Win32 subsystem controls the user interface. It manages the windows on the screen, displays output for other environment subsystems, and captures input from users and directs it to the correct subsystem or application. The Win32 subsystem starts applications in response to requests from the Windows Program Manager or the command shell application (console).

![](images/page_155_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["POSIX Subsystem"] -->|"Character I/O"| B["Win32 Subsystem"]
  C["OS/2 Subsystem"] -->|"Character I/O"| B
  D["Win32 Subsystem"] -->|"Run POSIX application"| A
  E["OS/2 Subsystem"] -->|"Run OS/2 application"| B
```
</details>

![](images/page_155_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Local logon request"] --> B("Security Subsystem")
  C["Remote file requests"] --> D("Network Server")
  B -->|"Return token handle"| D
  D -->|"Remote logon request"| B
```
</details>

Figure 5-8. Subsystem Interactions

In addition to the environment subsystems shown in a row at the top of the figure, two integral subsystems are depicted. These are system components that benefit from the protection offered by a client/server structure and their ability to be scheduled independently for execution. The security subsystem processes user logons, creates security tokens to represent user processes, and maintains a database of security information about user accounts. Network subsystems respond to requests that arrive from the network. More than one network subsystem (commonly called a network server) can be loaded into Windows NT to handle requests originating from different networks.

The following subsections discuss in more detail two types of interactions that occur among subsystems when users enter certain kinds of input. The first type of subsystem interaction occurs when a user attempts to log on to Windows NT, and the second type of interaction occurs when a user executes applications other than Win32 applications.

## 5.2.1 Logon

User logon is a new feature in Windows NT, designed to help make the operating system truly secure (as defined by the U.S. government). Logon prevents unauthorized users from accidentally or maliciously doing things they aren't supposed to do with other people's data.

There are two ways to gain access to Windows NT: through an interactive logon or by logging on over a network connection. The security subsystem ensures that any user who tries to access Windows NT has been given the authority to do so by a system administrator. In most cases, “authority” means that an entry exists for the user in Windows NT’s security account manager (SAM), a database containing user names, passwords, and other security information.

Jim Kelly and Cliff Van Dyke, developers with many years of security and networking experience, designed the security subsystem. One of many goals in their design was to ensure that Windows NT be flexible in the number and types of external logon devices it can support. To accomplish this, the logon architecture takes the form shown in Figure 5-9 on the next page.

Requests from users can be made either from a keyboard attached to a Windows NT system or over a network. Network requests generally manifest themselves as requests to connect to a network resource and/or to perform I/O operations. For both interactive and network requests, a local process must intercede and verify that the access is legitimate. The built-in Windows NT server or other network server performs this task for network requests. For interactive requests, a Win32 process waits for the user to press the Ctrl-Alt-Del key combination. When it detects this input, the logon process prompts the user for logon information.

![](images/page_157_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Interaction
  A["Interactive logon"] --> B["Win32 Logon Process"]
  C["Remote request"] --> D["Windows NT Server"]
  E["Remote request"] --> F["NetWare Server"]
  end

  B --> G["Security Subsystem"]
  D --> G
  F --> G

  subgraph Authentication
  H["Windows"] --> I["Windows NT Server"]
  J["SAM"] --> K["Other network or device packages"]
  L["database"] --> M["Other network or device packages"]
  end

  G --> H
  G --> I
  G --> J
  G --> K

  style A fill:#f9f9f9,stroke:#333,stroke-width:2px
  style B fill:#f9f9f9,stroke:#333,stroke-width:2px
  style D fill:#f9f9f9,stroke:#333,stroke-width:2px
  style F fill:#f9f9f9,stroke:#333,stroke-width:2px
  style H fill:#f9f9f9,stroke:#333,stroke-width:2px
  style I fill:#f9f9f9,stroke:#333,stroke-width:2px
  style J fill:#f9f9f9,stroke:#333,stroke-width:2px
  style K fill:#f9f9f9,stroke:#333,stroke-width:2px
```
</details>

Figure 5-9. Logon and the Security Subsystem

Two types of information are needed to verify a user's identity: identification information and authentication information. The first is a user's account name and the second is a password. However, Windows NT's security system is flexible enough that the ID information could take the form of an ATM card, for example, and the authentication information could be a personal information number. Similarly, if a retinal or fingerprint scanner were used to identify users, the ID information could be a user's name, and the authentication information could be a picture of the user's eyeball or a thumbprint.

After the security subsystem receives the logon information, it uses an authentication package to verify the information. Different authentication packages can be plugged into Windows NT's security system so that future input devices are easily supported. However, in a normal logon, the Windows or network authentication package checks the SAM database, and if the entered password matches one currently in the database, the authentication package returns the user's ID and a list of the group IDs to which the user belongs.

The security subsystem then obtains additional information about the user from its local policy database, including any privileges owned and quota limits. Finally, the security subsystem constructs an access token to represent the user and passes the token handle to the logon process, as shown in Figure 5-10. With that, the user has established a logon session with Windows NT.

![](images/page_158_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Win32 Logon Process"] -->|"⑤ Create a new process"| B["Win32 Subsystem"]
  C["Security Subsystem"] -->|"④ Return a token"| A
  D["Program Manager"] -->|"⑥ Start the user's shell"| B
```
</details>

Figure 5-10. Starting an Interactive User Session

For interactive logons, the Win32 logon process calls the Win32 subsystem to create a new process and attach the user's token to it. The subsystem starts a user shell in the process. Typically the shell is the Program Manager, as Figure 5-10 shows, although it could be a POSIX or other type of command shell.

For network logons, the network server uses the access token to impersonate the user and gain access to system resources. It can then copy a file or perform whatever action the remote user requested.

## 5.2.2 Running Applications

After an interactive user is logged on, the Win32 subsystem creates processes to run the various applications the user starts. When the user clicks on an icon, for example, the Win32 subsystem directs that mouse input to the Program Manager application. As Figure 5-II on the next page illustrates, the Program Manager in turn calls the Win32 subsystem to create a new process and start the application in it. The application then calls the Win32 subsystem to create windows, send messages, and so forth. When the user enters input, the Win32 subsystem directs the input to the correct application.

The Win32 subsystem is the link between the user and the rest of the operating system. Applications that call the Win32 API are clients of the Win32 subsystem and are “served” directly by it. However, the Win32 subsystem cannot run other applications directly because it does not implement 16-bit Windows, MS-DOS, OS/2, or POSIX APIs. Therefore, whenever a user starts an application whose image-file format the Win32 subsystem doesn't recognize,$^{4}$ the subsystem creates a process in which to run the application, but instead of starting it, the subsystem passes control of the process to another subsystem, as shown in Figure 5-I2. Thereafter, that application's API calls go directly to the subsystem that implements the API that the application requires.

![](images/page_159_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["User clicks on an icon (or enters the keyboard equivalent)"] --> B["Program Manager"]
  B --> C["Win32 Subsystem"]
  C --> D["New Application"]
  D --> E["Start the client application"]
  E --> C
  F["② Create a new client process"] --> C
  G["③ Start the client application"] --> D
  H["④ Call the Win32 API"] --> C
```
</details>

Figure 5-11. Starting a Win32 Application

Windows NT does not allow applications to call API routines from different operating system environments (Win32 and POSIX, for example) because doing so doesn't make sense from the standpoint of application portability and because it probably wouldn't work correctly. Each subsystem maintains its own notion of what constitutes a process or a file handle, for example, and the data structures used in one environment are unlikely to match those in other environments. Therefore, once the Win32 subsystem has assigned an application process to another subsystem, the application remains a client of that subsystem until the process exits. The Win32 subsystem continues to direct user input to the application.

In addition to managing user input, the Win32 subsystem displays application output on the screen. For output purposes, the Win32 subsystem views applications as one of two types: graphical or character based. Ordinary Win32 and 16-bit Windows applications are graphical in nature. They use menus and dialog boxes, they draw text and lines in a window, and so on. Character-based applications, in contrast, simply write line-oriented, textual output to the screen at the current position of the cursor. They are generally started from a command interpreter and exit to a command interpreter prompt upon completion. MS-DOS applications, such as CHKDSK and FORMAT, are character based, as are character-mode OS/2 applications $^{5}$ and all POSIX (IEEE 1003.1-conformant) applications.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">4. The Win32 subsystem actually calls the NT executive's virtual memory (VM) manager to load the application. The VM manager determines the application's image-file format, returning a status message to the Win32 subsystem.</span></small>

![](images/page_160_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["① User clicks on an icon for a POSIX application"] --> B["Program Manager"]
  B --> C["② Create a new process"]
  C --> D["Win32 Subsystem"]
  D --> E["③ Send the process handle to another subsystem"]
  E --> F["POSIX Subsystem"]
  F --> G["④ Start the application"]
  G --> H["POSIX Application"]
  H --> I["⑤ Call the POSIX API"]
  I --> F
```
</details>

Figure 5-12. Starting a Non-Windows Application

In Windows NT, character-based applications are transformed, in a sense, into graphical applications because their simple, line-oriented output is displayed inside a window. To achieve this effect without requiring programmers to rewrite character-based applications, Therese Stowell, formerly a programmer in the OS/2 file systems group, developed a set of Win32 API routines that direct the output of character-based applications to text windows managed by the Win32 subsystem. These windows are called consoles. The C runtime library, for example, calls the console routines to direct standard output for POSIX applications to a console window. Likewise, when an OS/2 application calls VIO functions or an MS-DOS application calls INT(10) functions, the OS/2 or MS-DOS environment subsystem, respectively, calls Win32 console routines to display the textual output.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">5. Presentation Manager applications are not supported in Windows N1's first release.</span></small>

Console windows sit alongside graphical windows in Windows NT, and users can pass text between the two via the Win32 Clipboard. Furthermore, with the availability of the new Win32 console routines, developers can write 32-bit, character-based applications for Windows NT. Most of the command-line utilities shipped with Windows NT are Win32 applications.

## 5.3 Win32 Subsystem

Although it runs different types of applications, Windows NT is first and foremost a Windows operating system. To be precise, it is the high-end Windows operating system in a family of Windows systems. With the release of Windows NT, computers from the smallest notebooks to large, multi-processor workstation computers can all run Windows applications. For application developers, this means that one development effort allows their applications to run on a broad range of computer hardware.

As mentioned earlier in this book, the Windows NT team started writing the system with the assumption that it would be a high-end OS/2 operating system that also supported the POSIX API. The switch from OS/2 to Windows came halfway through Windows NT's development, and although it was painful from a personnel and project-management point of view (that is, the OS/2 team had to scrap its code and begin anew), the change was somewhat inconsequential from an operating system design point of view. A Windows environment subsystem would plug into the NT executive and replace the OS/2 subsystem. Because the Windows subsystem would be the primary application programming and graphical user interface for Windows NT, it needed to provide a “super-Windows” environment, extending the capabilities available in the 16-bit Windows system with a 32-bit API and other advanced features.

Therefore, when creating the new Windows environment, Scott Ludwig, Chuck Whitmer, and others in Leif Pederson's 32-bit Windows team began to examine existing Windows software through the lens of Windows NT. The Windows environment on NT would have to provide a programming environment suitable for high-end workstations. It would also have to achieve many of the NT executive's goals, such as the following:

■ Establish a 32-bit, linear (flat) memory model
Implement preemptive multitasking
■ Ensure robustness and security

Although these goals represent some far-reaching changes to the 16-bit Windows system, to an application developer or a user, Windows NT is a familiar environment. Windows NT provides additional capabilities, but wherever possible it retains existing Windows functionality. To the NT executive, the Win32 subsystem is a native NT application, albeit a sophisticated one. It is completely rewritten for Windows NT and uses native NT services as its base. Although the subsystem resides in an application process, Windows NT is dependent on it to interact with the user and to provide a programming environment and an API for other applications.

The Win32 subsystem takes its name from Microsoft's new 32-bit Windows API. This API, available on Windows NT and MS-DOS, extends the 16-bit Windows API not only to use a 32-bit flat memory model but also to augment its operating system capabilities. The Win32 API adds features such as I/O, sophisticated memory management, object management, multithreaded processes, and security, as well as enhanced graphics and window management.

The Win32 subsystem is not entirely new. A team of developers took the window management code and the user interface code from Windows 3.0 and used as much of it as they could, discarding and rewriting those portions that could not be made robust, secure, preemptive, and so on. This team also incorporated Windows 3.1 features so that the user interface of Windows NT would be compatible with Windows 3.1. In contrast, the graphics portion of the Win32 subsystem is almost all new; a separate team redesigned the graphics engine from the ground up, writing it largely in C++.

The following subsections offer some general information about the Win32 API, outline the basic structure of the Win32 subsystem, and detail some of the ways in which the design of the Win32 subsystem differs from the design of the 16-bit Windows system.

## 5.3.1 32-Bit API

Microsoft put a lot of energy and resources into establishing Windows as its preeminent application development environment. In 1990, Steve Ballmer, then Senior Vice President of Microsoft's Systems division, began shouting his favorite new slogans to whomever would listen: "Windows, Windows, Windows!" and "Windows Everywhere!" $^{6}$  Although his exuberant humor always yielded a laugh at company meetings, his latter slogan has some notable implications. As Chapter 1, "The Mission," noted, Microsoft saw a need to create a high-end operating system that could exploit advances in hardware technology. The Windows 3.0 API, which was designed for use on top of MS-DOS, was restricted in this regard. In order to become an advanced operating system environment, the Windows 3.0 API needed to evolve.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">6. Given his penchant for slogans, Ballmer was appropriately promoted to Executive Vice President in charge of Worldwide Sales and Support. After the promotion, he updated his slogan to “Windows, Windows, Windows for customers, customers, customers!”</span></small>

The Windows API needed to provide a complete and sophisticated application development environment, one not limited by old software technology or reliant on any particular hardware architecture. The API needed to support larger amounts of memory, a variety of processors, and multi-processor computers, and create a secure environment for “you bet your business” applications.

Despite these ambitious goals, Microsoft's number-one priority in the evolution of the Windows API was the following: Make the new API compatible with the 16-bit Windows API in function names, semantics, and use of data types whenever possible. All Win32 API routines must provide an upwardly mobile path for the migration of existing 16-bit Windows applications to Windows NT.

With that goal firmly in mind, the Windows and Windows NT developers set about establishing the following additional goals for the new Windows API:

- Change the API to use a 32-bit, linear memory architecture. The API should break its reliance on the segmented memory model established by the Intel x86 family of processors to free applications from the constraints of its 64-KB code and data limits and allow them to maximize their portability to RISC and other nonsegmented hardware platforms.
Make the 32-bit API the same on MS-DOS and on Windows NT so that developers can run their applications without modification on a broad range of computers, from the low end to the high end.
■ Make the application environment a secure one by instituting a virtual memory system in which each application runs in its own address space and by providing object protection mechanisms in the API.
- Add advanced operating system capabilities to the API, such as multithreaded processes, API-based I/O capabilities, process synchronization, memory management, and national language (internationalization) support.

To create the new Win32 API, Microsoft developers and program managers took the Windows 3.0 API and modified it to meet the goals listed above. Microsoft then recruited “guinea pigs” from both inside and outside the company to help hone the result for ease of use and ease of porting.

The Win32 subsystem makes the Win32 API available to applications on Windows NT. Because the NT executive's virtual memory system is based on a 32-bit, per-process, linear address space, applications that call the Win32 API incur less overhead than those using the 16-bit Windows API or the MS-DOS API. Therefore, Microsoft encourages programmers writing new applications to use the Win32 API, which is available on both Windows NT and on MS-DOS.

The Win32 API functions differ in several uniform ways from the same API functions provided in Windows 3.0. The biggest difference is that certain data structures, such as handles, pointers, and drawing coordinates, have been widened from 16 bits to 32 bits and are no longer based on a segmented view of memory. In cases in which the wider parameters would affect existing applications, the Win32 API adds a new function that parallels the capabilities of the existing function so that existing applications do not break and can migrate to the Win32 API over time. For example, integer parameters and pointers have been changed from a segment:offset format to a flat, 32-bit format, and coordinates used in drawing functions are 32 bits wide rather than 16 bits wide.

A whole new set of Win32 API routines provides advanced operating system capabilities, such as I/O, synchronization, memory management, security, and threads. Although designed to retain the feel of the old Windows API, the new services more or less directly export native NT services, making the power of NT available to Win32 programmers. And although many of these Win32 features were directly borrowed from the NT executive, they are also being re-created for MS-DOS. Certain advanced features, such as asynchronous I/O capabilities, are available only on Windows NT, however.

One new feature the Win32 API provides—security—pervades the interface. Win32 security was implemented by Jim Anderson, a developer whose varied software background includes, among other things, building quality-control computers for Ford Motor Company engine plants. The security features he developed for the Win32 subsystem are user-mode extensions to the security capabilities that Jim Kelly, Robert Reichel, and others designed into the NT executive's object architecture.

The Win32 subsystem implements object-based security in the same way the NT executive does; the Win32 subsystem protects shared Windows objects from unauthorized access by placing NT security descriptors on them. As in the NT executive, the first time an application tries to access a shared object, the Win32 subsystem verifies the application's right to do so. If the security check succeeds, the Win32 subsystem allows the application to proceed.

The Win32 subsystem implements object security on a number of shared objects, some of which were built on top of native NT objects. The Win32 objects include desktop objects, window objects, menu objects, and—as in the NT executive—files, processes, threads, and several synchronization objects.

Redesigning certain parts of the Windows graphical user interface for the Win32 subsystem (a topic described shortly) and adding security features to the Win32 API make the Win32 subsystems, as well as the NT executive, secure and robust.

## 5.3.2 Structure

The Win32 subsystem retains the basic structure of the 16-bit Windows system. It consists of the components shown in Figure 5-13.

The subsystem is divided into five modular pieces: the window manager, which handles input and manages the screen; the graphics device interface (GDI), which is a drawing library for graphics output devices; operating system functions; the console, which provides text window support; and the Win32 graphics device drivers. $^{7}$  Each component implements API routines that application programmers can use to create graphical applications. Together, these programming interfaces make up the Win32 API.

The window manager does the work that makes Windows NT look like Windows. The window manager controls windows on the screen, directs user input to applications, establishes standard Windows objects, transfers data to and from the clipboard, and handles other visible and invisible tasks. It also provides API routines that let applications create graphical user interfaces. For example, it shields applications from dealing directly with devices by providing standard routines they can call to get information from input devices. The window manager also keeps track of the windows on the screen, their sizes, and their layering. When a user makes a window larger or smaller, for example, the window manager notifies the affected application. Similarly, it tells applications when they should repaint their windows, and when they do so, it repaints only the portions of the window that should be visible. The window manager also allows applications to cut information to the Clipboard and then places the information in the input stream of the application to which the user pastes it.

![](images/page_165_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  Console["Console"] --> OperatingSystemFunctions["Operating System Functions"]
  OperatingSystemFunctions --> WindowManager["Window Manager"]
  WindowManager --> GraphicsDeviceInterface(GDI)["Graphics Device Interface (GDI)"]
  GraphicsDeviceInterface(GDI) --> GraphicsDeviceDrivers["Graphics Device Drivers"]
```
</details>

Figure 5-13. Win32 Subsystem

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">7. Each of these components resides in a separate DLL. The DLL for the window manager is called User32, and the DLL containing operating system functions is called Kernel32 (not to be confused with the NT kernel).</span></small>

The GDI component of the Win32 subsystem provides a rich set of API routines for drawing lines, figures, symbols, and text on graphics output devices (such as the video display or a plotter) and for performing sophisticated graphics manipulations. The window manager calls these routines to draw windows and other symbols, and the console component calls them to draw text in a window, but applications can also call the GDI API routines directly. GDI, in turn, calls the graphics device drivers to display figures and text, and the graphics device drivers call NT device drivers to manipulate device hardware.

Like the console component, the operating system component of Win32 is largely new. It allows Win32 applications to perform full-featured I/O, manipulate operating system objects (in addition to graphical objects), synchronize their threads' execution with system events and with other applications, manage memory in a sophisticated way, share resources securely, and create multithreaded applications. These Win32 functions are based on features of the NT executive, and they call NT system services directly.

## 5.3.3 Design Changes

MS-DOS/Windows is a small, streamlined operating system environment. It was designed to run on personal computers that did not have large amounts of memory and certainly didn't have the fast processors Intel and RISC manufacturers are producing today. On the smaller computers in which every byte and every CPU cycle counts, it was not practical to make Windows a completely robust environment because doing so carries with it a certain cost in terms of code size and speed.

Windows NT, on the other hand, is designed as an operating system that can serve any number of networked users and that can run sophisticated banking or sensitive government applications. In such environments, it is not acceptable to allow one application to adversely affect others or to hang the operating system. Therefore, making the Win32 subsystem robust was an important goal.

To protect the operating system from applications, the Win32 window manager needed to operate a bit differently than did the original window manager. Led by Scott Ludwig, an 8-year veteran of Windows and Presentation Manager programming, the Window Manager team set about making the 32-bit version a more robust and reliable environment than was the 16-bit window manager. Some key changes include the following:

■ Desynchronize the Windows input model
■ Institute preemptive thread scheduling
- Add object-handle validation and object locking

The first change refers to how the Win32 subsystem handles user input, such as keystrokes and mouse clicks. The 16-bit window manager had a synchronous input model, which means that it placed all user input into a single queue (first in, first out) and parceled it out to applications as they requested it. After entering input, the user had to wait until the application processed it before any subsequent input he entered would be processed. Because only one application at a time could retrieve its input, each application had to retrieve input from the queue in a timely way in order for all applications to execute unhindered. Figure 5-14 illustrates the synchronous input model.

Using this model, things sometimes went wrong. Perhaps an application got in a muddled state and stopped retrieving input or perhaps it was too busy doing something else to get its input quickly. When this happened, other applications might stop because they couldn't get the input they needed to continue. To the user, the operating system appeared to hang.

The input model for the 16-bit window manager required significant redesign, but as a result, the robustness of the Win32 subsystem is greatly improved. In the new input model, designed by David Pehrson and Scott Ludwig, each application gets a private input queue, as shown in Figure 5-15 on page 144.

When a user enters input, the Win32 subsystem immediately determines which application the input is intended for (by checking which window is currently active or on which window the mouse cursor is positioned). The 32-bit window manager places the input in the correct application queue, and the application retrieves the input when it is ready. If the application stops retrieving its input for some reason, other applications are not affected.

![](images/page_168_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  InputDevices["Input Devices"] --> Queue["Input Queue"]
  Queue --> Message1["Message for application 1"]
  Queue --> Message2["Message for application 2"]
  Queue --> Message3["Message for application 3"]
  Queue --> Application1["Application 1"]
  Queue --> Application2["Application 2"]
  Queue --> Application3["Application 3"]
  Application1 --> Blocked["Blocked"]
  Application2 --> GetInput["Get input"]
  Application3 --> Blocked["Blocked"]
```
</details>

Figure 5-14. 16-Bit Windows Input Model

The Win32 subsystem's second major change from 16-bit Windows is full preemptive multitasking. In a robust operating system, it is unacceptable for one application to stop working with no way for the operating system to break into or terminate the application's execution. The 16-bit Windows system relies on applications to yield the processor occasionally so that other applications can run, something that doesn't always happen. In Windows NT, the Win32 subsystem (with crucial support from the NT kernel) forces applications to yield the processor. Each application thread is allowed to run only for the duration of its time quantum. The NT kernel then interrupts the thread and checks whether a higher priority thread should run.

With true preemption, the Win32 subsystem not only forces each application to yield the processor, but it can also force a Win32 application to terminate. For example, if an errant application hangs or if the user just doesn't want it around anymore, he can click on the End Task button in the Windows Task Manager. When running under the 16-bit Windows system, a poorly behaved application can prevent itself from being terminated or, in especially nasty cases, can even prevent the Task Manager from coming to the foreground. In Windows NT, however, the Win32 subsystem calls the NT executive to force the application to terminate, and it always succeeds. Also, because the application thread is based on an NT thread object, the NT process manager sends a message to the termination port registered for the thread. The environment subsystem that is responsible for the application receives the message and cleans up any global information it was maintaining about the terminated application.

![](images/page_169_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  InputDevices["Input Devices"] --> Queue1["Input Queues"]
  InputDevices --> Queue2["Input Queues"]
  InputDevices --> Queue3["Input Queues"]
  
  Queue1 --> Application1_1["Application 1"]
  Queue1 --> Application2_2["Application 2"]
  Queue1 --> Application3_3["Application 3"]
  
  Queue2 --> Application2_2["Application 2"]
  Queue2 --> Application3_3["Application 3"]
  
  Queue3 --> Application3_3["Application 3"]
  
  Application1_1 -- "Get input" --> Application1_1
  Application2_2 -- "Get input" --> Application2_2
  Application3_3 -- "Get input" --> Application3_3
```
</details>

Figure 5-15. Win32 Input Model

In addition to desynchronizing the input model and implementing preemption, the Win32 subsystem validates object handles. Object handles are sometimes a problem in the 16-bit Windows system because it assumes that applications always pass valid handles—that is, handles that actually point to the objects that Windows expects them to point to. If Windows expects a handle to a window and an application passes it something that doesn't point to a window, the Windows software can become disastrously confused.

The Win32 subsystem, in contrast, validates the handles that applications pass to it. It does so by examining the contents of the handles it receives. Like an NT object handle, a Win32 object handle is an index into a table. The handle and its corresponding table entry contain specific information about the object to which the handle refers. The Win32 subsystem can verify that the handle points to an object of the type the Win32 subsystem expects. It can even determine whether the handle points to the correct instance of the type. In addition to validating object handles, the Win32 subsystem implements a form of object retention similar to that in the NT executive. In the 16-bit Windows system, it's possible for an application to delete an object while the operating system is still using it, a situation that can lead to unpleasant system errors. The Win32 subsystem, however, maintains a reference count for the objects it needs. An application can still "delete" the object, but the subsystem won't remove the object from memory until the system has finished using it.

Win32's GDI component wasn't simply a revision of the 16-bit version—it was entirely rewritten. The new version was designed by Chuck Whitmer and written by a team of developers managed by Kent Diamond. The primary goals for the GDI component of the Win32 subsystem were to replace assembly language code with portable C code and to redesign the GDI's inner workings to support some advanced capabilities. The new GDI's features include Bézier curves, which give users of drawing packages fine-tuned control in drawing arcs; paths, which let users create arbitrarily shaped objects using sequences of drawing commands; object transformation, which lets applications map the contents of one coordinate space into another; and later, correlation, a way by which applications can easily determine whether one object or region overlaps another.

Another design change in Win32's GDI is the new device driver interface, which borrowed from the GDI team's collective experience with both the 16-bit Windows and the Presentation Manager graphics engines. This new interface improves upon both previous engines, giving Win32 graphics device drivers (which are responsible for creating device-specific images and sending them to output devices) a finer degree of control. For example, the GDI tailors the input it provides to a driver depending on what operations the driver understands. For example, if a particular driver understands Bézier curves, the GDI passes complete Bézier curves to it as input. If a driver doesn't understand Béziers, the GDI breaks the curve into simple line segments before sending it to the driver. In addition, the GDI incorporates powerful new functions for creating bitmap images, which video and printer drivers in particular can use in lieu of writing their own functions. With this support, it is easier for developers to get device drivers up and running quickly. Developers can rely on the GDI to do most of the work, adding only device-specific enhancements and optimizations to the device driver.

Despite all the improvements mentioned thus far, perhaps the biggest change in both the window manager and in the GDI was the implementation of Win32 as a protected subsystem, that is, as a server process. As described earlier in this chapter, the designers of each Windows NT environment subsystem divided their API routines into two groups: those routines that use only private data and those that use global data. The former subset can be implemented in the client-side DLL to optimize performance. The latter subset, however, must be implemented in the subsystem's address space so that global data is protected and yet is available to all clients of the subsystem. This change in design affects how one might choose to write a Win32 application, particularly when calling GDI functions.

Although the GDI regards virtually all data as private to a client process, when drawing objects, all the processes share their output device—the screen. The screen, then, is effectively “global data,” and GDI functions that change the state of the screen must be implemented in the Win32 server instead of in the client-side DLL. To achieve maximum performance for these functions, the GDI component implements several optimizations. For example, to change the colors on the screen, a Win32 application might call a GDI function to set the foreground color, call again to set the background color, and then perform several other operations before drawing anything on the screen. Instead of calling the subsystem once for each of these GDI functions, the client-side DLL stores the changed information in a buffer. When the application draws something on the screen, the DLL sends all the changed data to the subsystem in a single message. In the present example, the subsystem would update the screen colors in the DLL, waiting to send the color changes to the server until it draws its first line. Attribute caching, as this buffering technique is called, minimizes the number of context switches and the time spent passing messages between the client and the subsystem.

The GDI uses a similar optimization, called batching, to minimize context switching between the client and the server. Batching is a technique in which, for example, the GDI DLL stores multiple function calls in a queue, sending them to the server in a single message when the queue gets full or when the user enters input. When the Win32 server receives the message, it executes the functions in sequence before returning control to the client. Before implementing this technique, the GDI developers tested it to be sure that screen output would not appear jumpy or intermittent. Their testing indicated that function calls are sent to the server frequently enough that output appears smooth and measured.

Application writers must keep these performance optimizations in mind when writing new multithreaded Win32 applications. If two threads are working together, they must synchronize their execution to be sure that their operations execute in the proper order. For example, they must be aware that simply because a thread has called an API function doesn't mean that the result is visible on the screen immediately. The function call might be stored in the thread's buffer, waiting to be flushed to the screen. GDI provides the GdiFlush() function to let threads force cached function calls to be sent to the Win32 server.

Another effect of the client/server model is that applications that repeatedly manipulate and redraw large bitmaps can perform poorly compared to device-independent figures drawn using GDI calls. Because each object or bitmap is private to the client application, it must be sent in a message to the server each time the screen is updated. To maintain optimum performance, applications should either redraw only the modified portions of a bitmap image, if possible, or rely on GDI functions to draw all images, taking advantage of the GDI's caching and batching techniques to optimize performance. The new Win32 GDI API is better equipped than the 16-bit Windows GDI API to provide all the drawing capabilities sophisticated applications require.

## 5.4 MS-DOS and the 16-Bit Windows API

One of the first thoughts a potential Windows NT user is likely to have is, "Well, the high-end features are nice, but will Windows NT run my favorite MS-DOS and Windows applications?" It's an important question, given the investment that most users have in existing applications. Clearly, the bulk of potential Windows NT users depend heavily on MS-DOS and 16-bit Windows applications and will continue to do so for a long time. Supporting these users was an important consideration in Windows NT's development.

Fortunately, Windows NT's client/server model can easily accommodate multiple application execution environments. Including an MS-DOS environment and a 16-bit Windows environment involved complicated and detailed work, but it didn't change the design of the operating system.

Matthew Felton, who has an extensive MS-DOS background and who worked previously on OS/2's MS-DOS compatibility environment, led the team that created the MS-DOS and 16-bit Windows subsystems on Windows NT. The two projects are closely related and shared a set of broad goals:

- Allow users to easily migrate from MS-DOS or 16-bit Windows to Windows NT
- Run all major MS-DOS and 16-bit Windows applications while protecting the rest of the operating system from them

- Maintain binary compatibility for applications between CISC and RISC hardware platforms
- Allow 16-bit Windows applications to run as peers of 32-bit Windows applications

On MS-DOS, Windows is a sophisticated graphical application that extends the capabilities of the underlying operating system. On Windows NT, both MS-DOS and 16-bit Windows are applications: They are environment subsystems that call the Win32 API and occasionally native NT services. Figure 5-16 illustrates how MS-DOS and 16-bit Windows fit into Windows NT's system structure.

The MS-DOS and the 16-bit Windows subsystems run in user mode in the same way that other environment subsystems do. However, unlike the Win32, OS/2, and POSIX subsystems, they are not server processes, per se. MS-DOS applications run within the context of a process called a virtual DOS machine (VDM). A VDM is a Win32 application that establishes a complete virtual computer running MS-DOS. For example, it allows MS-DOS applications to issue machine instructions, to call the BIOS, to directly access certain devices, and to receive interrupts. Any number of VDM processes can run at the same time, each within a separate console window.

![](images/page_173_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph sg_16_Bit_Windows_on_Win32_WOW["\"16-Bit Windows on Win32 (WOW)\""]
  A["Separate 16-Bit Windows Applications"] --> B["Win32 Subsystem"]
  C["Virtual DOS Machine"] --> B
  D["Virtual DOS Machine"] --> B
  E["Win32 Application"] --> B
  end
  F["User Mode"]
```
</details>

Kernel Mode

Figure 5-16. MS-DOS and 16-Bit Windows Subsystems

The 16-bit Windows environment is a hybrid application, one that runs within the address space of a VDM process. It calls the Win32 API to do most of its work but occasionally calls NT services as well. The developers of the 16-bit Windows environment refer to it as WOW, which is short for Windows On Win32.

Creating MS-DOS and the 16-bit Windows environments as user-mode subsystems gives them the same code and data protection that the other subsystems have. It protects the NT executive from problems that might occur in the environments because they can access the NT executive only by calling system services. This strategy also protects the MS-DOS applications from the 16-bit Windows applications and vice versa, and it partitions their address spaces from those of the 32-bit Windows applications.

## 5.4.1 Virtual DOS Machines (VDMs)

A VDM is an MS-DOS session created whenever a user starts an MS-DOS application on Windows NT. Windows NT allows any number of MS-DOS applications to run simultaneously, and they can pass textual data to each other and to Windows applications via the Clipboard.

It is a tricky endeavor to run MS-DOS applications on Windows NT because they are, naturally, written in assembly language, and they assume that they have free access to memory, devices, and so forth. In a full-fledged, multiuser operating system, MS-DOS applications can't have free rein, but they must be allowed to run as if they do. Sudeep Bharati and Dave Hastings, VDM's primary developers, accomplished this subterfuge by placing each MS-DOS application in its own process—the VDM—with a private virtual address space containing all the MS-DOS code and the MS-DOS drivers that the application needs to run.$^{8}$ Within its virtual address space, the application can do what it likes. The NT executive's virtual memory (VM) manager controls the physical memory usage of the application and ensures that it doesn't overrun other processes.

When a user clicks on the MS-DOS icon (or on an MS-DOS application icon), the Win32 subsystem starts Windows NT's command shell in a console window. The command shell departs from the OS/2 model of executing 32-bit commands in one shell and MS-DOS commands in another. Although it looks like the MS-DOS command shell, it is equally capable of executing 32-bit Windows NT commands and 16-bit MS-DOS commands within the same console window, even piping output between the command-line applications. When the user enters a command, the command shell simply calls the Win32 CreateProcess() routine to execute the image. If the command is an MS-DOS image, the Win32 subsystem starts a VDM process, which loads the MS-DOS application into the VDM's virtual address space and executes it. When the MS-DOS application generates output, the VDM calls Win32 console routines to display the output in its console window.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">8. Windows NT's initial MS-DOS environment uses MS-DOS 5.0 source code and is therefore compatible with MS-DOS 5.0. It is also compatible with LIM-EMS 4.0, DPMI .9, and XMS 3.0. VCPI is supported on the MIPS processors but not on the Intel x86 processors. Windows NT's MS-DOS environment also does not support applications that write directly to the hard disk or floppy disk, as doing so would compromise the integrity of the file system.</span></small>

As it runs, an MS-DOS application must have access to the MS-DOS operating system, or at least to something that looks and works like MS-DOS. A VDM is, in essence, a virtual MS-DOS operating system running on a virtual, Intel x86-based computer. Figure 5-17 shows the layout of the VDM's virtual address space on Intel x86-based machines.$^{9}$

![](images/page_175_image_3.webp)

<details>
<summary>text_image</summary>

Instruction Execution Unit
32-Bit MS-DOS Emulation
Virtual Device Drivers
16 MB
Virtual Address Space Layout
640 KB
MS-DOS Application
16-Bit MS-DOS Emulation
0
Trap handler
620 KB or more available
MS-DOS 5.0 source code
</details>

Figure 5-17. Virtual DOS Machine (VDM)

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">9. The memory layout and contents are roughly the same on the MIPS platforms with the instruction execution unit replaced. On the MIPS-based platform, the instruction execution unit emulates Intel instructions using MIPS processor instructions. Insignia Solutions, Ltd., created this code as well as the virtual device drivers shown in Figure 5-17. Insignia's virtual device drivers are used on both the Intel and MIPS platforms for compatibility.</span></small>

The 16-bit MS-DOS emulation is derived from MS-DOS 5.0 source code minus file system support. It resides in the lowest portion of the VDM's virtual address space, with the MS-DOS application directly above it. The application has access to at least 620 KB of memory.

Although the code below the 16-MB boundary is based on 16-bit segmented addresses, the code above this boundary is written with 32-bit flat addresses, Windows NT's format. The 32-bit portion of the VDM's address space is sophisticated. It includes a collection of virtual device drivers and 32-bit MS-DOS emulation code that is the same across different processor architectures. The instruction execution unit is a processor-dependent block of code. The Intel x86 version, written by Microsoft's Dave Hastings, acts as a trap handler (see Chapter 7, "The Kernel"), capturing instructions that cause hardware traps and transferring control to the code that handles them, such as the virtual device drivers. On the MIPS processors, this code is an instruction emulator, converting x86 instructions to MIPS instructions.

The virtual device drivers act as a layer between MS-DOS applications and the hardware attached to the Windows NT machine. In its first release, the VDM environment provides virtual device drivers for standard PC devices, including the mouse, keyboard, printer and COM ports, and so on. The 32-bit VDM code handles MS-DOS I/O operations by trapping them and calling either Win32 API functions or the NT executive to carry out the I/O. For example, the VDM processes COM port requests by opening the COM device driver and sending it I/O control codes (IOCTLs). To update the video, a thread within the VDM periodically examines the video RAM in which the MS-DOS application is writing and calls the Win32 console APIs to update the screen pixels that have changed.

Although many MS-DOS sessions can run at once, their memory usage remains relatively low. The first 640 KB of virtual memory in each process, plus any memory the process uses up to the I6-MB boundary, is unique and not shared among VDMs. Above the boundary, however, the NT executive's VM manager shares one copy of the 32-bit code among all VDM processes. Furthermore, because VDMs are simply user-mode processes, they are entirely pageable. This means that NT's VM manager loads into physical memory only those portions of the MS-DOS 5.0 code and the MS-DOS application code that the application uses, as it uses them. It also temporarily transfers the applications' memory contents to disk if memory usage on the system is high. (See Chapter 6, "The Virtual Memory Manager," for more information about virtual memory management.)

MS-DOS applications are not multitasking because each application assumes it is the only one running on an MS-DOS machine. However, NT's kernel component treats an MS-DOS thread like any other thread. When the thread's time quantum expires, the kernel interrupts it and context switches to another thread, rescheduling the MS-DOS thread later. Because some MS-DOS applications simply sit in a tight loop checking for keyboard input (and hogging CPU cycles), the VDM environment detects this idle state and, when it occurs, gives other waiting threads higher scheduling priority.

## 5.4.2 Windows on Win32 (WOW)

One of the primary goals for the 16-bit Windows environment (WOW) was to make no user-visible distinctions between 16-bit and 32-bit Windows applications. Users start 16-bit applications in the same way they start Win32 applications. Both types of applications run simultaneously, indistinguishable from one another.

Although 16-bit and 32-bit applications look the same to a user, they actually run under the control of different parts of the operating system. The WOW environment, designed and implemented by Jeff Parsons, Matthew Felton, Chandan Chauhan, and Ramakrishna Nanduri is essentially a multithreaded VDM, each of whose threads executes a 16-bit Windows application. Running the applications within a single virtual address space mimics the normal behavior of 16-bit Windows, in which all applications are single-threaded and reside within the same address space. The WOW environment calls the Win32 API to create and manage on-screen windows for each of its 16-bit applications. With regard to user input, the WOW environment is treated as a single Win32 application, as shown in Figure 5-18.

Like an MS-DOS application, the first time the user starts a 16-bit Windows application, the Win32 subsystem detects that the executable image runs on MS-DOS, and it starts a VDM process. Once started, the VDM loads the WOW environment. The virtual address space for the WOW VDM is shown in Figure 5-19 on page 154.

The address space of the WOW subsystem is structured similarly to that of an MS-DOS application process. The same MS-DOS code resides in the lowest portion of WOW's address space, with the Windows 3.1 kernel code above it. The kernel code, with its multitasking support removed, handles Windows 3.1 memory management functions and loads executable images and dynamic-link libraries for the 16-bit Windows applications. Above that code lie the window manager and the GDI stub routines, and the 16-bit Windows applications reside above the stub routines. Any number of applications can run there, their code and data paged into memory by NT's VM manager as the applications access it.

![](images/page_178_image_1.webp)

<details>
<summary>flowchart</summary>

This diagram illustrates the data flow and processing logic for a system involving input devices, input queues, and output queues in a WOW environment.
</details>

Figure 5-18. Input Model for the WOW Environment

In the WOW subsystem, 16-bit Windows multitasking code is replaced by WOW code, by calls to the Win32 API, and by the NT executive's multitasking code. Once the WOW environment is running, the Win32 subsystem sends it a message each time the user starts a 16-bit application. WOW responds by loading the application into memory and calling the Win32 CreateThread() API routine to create a thread to run the application. Although all other threads are scheduled preemptively in Windows NT, the Win32 subsystem schedules WOW threads nonpreemptively to make the WOW environment compatible with 16-bit Windows. This does not mean that WOW threads are allowed to run as long as they want. The NT kernel still interrupts a WOW thread's execution to let non-WOW threads in the system run. However, when it switches back to WOW, the kernel selects only the interrupted WOW thread to continue; all other WOW threads remain blocked until the current one yields the processor. This behavior parallels the nonpreemptive multitasking that Windows 3.x applications expect, without affecting Win32 or other applications running on Windows NT.

![](images/page_179_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Virtual Address Space Layout
    direction TB
  A["Instruction Execution Unit"] --> B["32-Bit Window Manager and GDI Thunks"]
  A --> C["32-Bit MS-DOS Emulation"]
  A --> D["Virtual Device Drivers"]
    E["Windows 3.x Applications"] -.-> A
    F["Window Manager and GDI Stubs"] -.-> A
    G["Windows 3.1 Kernel"] -.-> A
    H["16-Bit MS-DOS Emulation"] -.-> A
    I["0"] -.-> A
  end
  B <--> D
```
</details>

Figure 5-19. 16-Bit Windows on Win32 (WOW)

Above the 16 MB boundary in the WOW subsystem's address space is the same code found in the MS-DOS application processes: the virtual MS-DOS device drivers, 32-bit MS-DOS emulation, and the hardware-dependent instruction execution unit. In addition, there is a block of 32-bit window manager and GDI code, which mirrors the 16-bit code in the lower portion of the address space. This 32-bit code is responsible for translating 16-bit segmented addresses into 32-bit flat addresses. For example, when a 16-bit Windows application calls the window manager or the GDI functions, the 16-bit stubs shown in Figure 5-19 call equivalent 32-bit API functions in the high portion of the WOW subsystem's address space. The 32-bit window manager and GDI code takes the 16-bit addresses supplied by the application and modifies (or "thunks") them to conform to the 32-bit flat addressing model. It then calls the Win32 API to carry out the operation. When the Win32 subsystem returns its results, the 32-bit WOW code thunks the 32-bit addresses back to 16-bit segmented addresses and returns the results to the application. Because the 16-bit API is not really implemented in WOW, any 16-bit Windows applications that rely on the internal structure of the 16-bit window manager or GDI are not guaranteed to work on Windows NT.

## 5.5 Message Passing with the Local Procedure Call (LPC) Facility

In Windows NT's client/server model, much hinges on the success of the local procedure call (LPC) facility. Although, ironically, each subsystem does its best not to send LPC messages (see Section 5.1.2), the subsystems must do so upon occasion.

When two threads exist within the same process, they share an address space and can communicate and pass data easily. They use simple synchronization mechanisms to access data in the proper sequence. When two threads are in different processes, however, they must bridge the gap between their separate virtual address spaces by copying data from one address space into another or by creating a region of shared memory that is visible in both address spaces. LPC is a message-passing facility provided by the NT executive. It is used in the latter situation—that is, between two processes, a client and a protected subsystem (server), located on the same computer. The design of the LPC facility mimics the procedure-call model used by the industry-standard, remote procedure call (RPC) facility, which is used for passing messages between client and server processes on different computers. In the RPC facility, the application sending the message does not know it is passing a message; it simply calls an API routine that resembles any other API routine. A stub procedure repackages the parameters to the routine and calls the RPC facility to send them to a remote server. Results are returned through the same channel. (See Chapter 9, “Networking,” for more information.)

Windows NT's LPC facility works like the RPC facility but is optimized for two processes running on the same Windows NT system. An application calls an API routine in a DLL to which it is linked, and the DLL does the work necessary to send the message to a Windows NT protected subsystem. Although the RPC facility is a general mechanism used on different types of operating systems, the LPC facility is specific to Windows NT and therefore takes advantage of Windows NT features to make it faster and more efficient than a generalized RPC facility.$^{10}$

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">10. The LPC facility is not available directly to Win32 applications on Windows NT, but the RPC facility is available. Based on the machine's configuration, RPC will use LPC for passing messages locally and will use named pipes for passing messages between computers. Win32 applications can use named pipes or RPC.</span></small>

The NT executive's LPC facility supplies three different ways to pass messages, each designed for a different situation:

- Sending a message to a port object, which is associated with a server process
- Sending a message pointer to a server's port and passing the message in shared memory
Passing a message to a particular server thread through a dedicated shared memory region

In addition, the LPC facility supplies a sophisticated callback mechanism that allows a server to reply to a message by requesting more information from the client. $^{11}$

The following subsection examines how a client process establishes a connection with a server process by using a port object. The subsequent subsection examines the different types of LPC message passing and LPC callbacks in more detail.

## 5.5.1 Port Object

In all forms of LPC message passing, a client process must establish a communication channel with a protected subsystem before it can send a message to the subsystem. The NT executive, like the Mach operating system, uses a port object as its means for establishing and, in most cases, maintaining a connection between two processes.

Any number of clients can call a protected subsystem, and ultimately, each needs a secure and private communication channel. To accommodate this need, the NT executive implements two types of ports. They are structurally equivalent but differ in their common names and in how NT uses them. One type of port is called a connection port, and it gives client applications a place to call to set up a communication channel with the server. Connection port objects have names, which makes them visible to all NT processes. Figure 5-20 illustrates, step by step, how a client process initiates contact with a protected subsystem and how subsequent messages are transmitted.

To initiate contact with a protected subsystem, a client process opens a handle to the protected subsystem's connection port object and then sends it a connection request. The server, which has one or more threads waiting to receive such requests, responds by creating two unnamed (and therefore private) communication port objects, keeping one handle and returning the other handle to the client. The client uses its communication port handle to send subsequent messages or callbacks to the protected subsystem and to listen for replies from the subsystem. The subsystem uses its handle in the same way to communicate with the client.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">11. Callbacks in the NT executive's LPC facility should not be confused with callback procedures in Windows applications.</span></small>

![](images/page_182_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Client_Process ["Client Process"]
  A["① Send request to connect"] --> B["Connection Port"]
  C["② Accept connection request and create two communication ports"] --> D["③ Send request and wait for reply"]
  E["④ Reply"] --> F["③ Send request and wait for reply"]
  D --> G["④ Reply"]
  F --> H["③ Send request and wait for reply"]
  G --> I["④ Reply"]
  end
  subgraph Server_Process ["Server Process"]
  J["② Accept connection request and create two communication ports"] --> K["③ Send request and wait for reply"]
  L["③ Send request and wait for reply"] --> M["④ Reply"]
  K --> N["③ Send request and wait for reply"]
  M --> O["④ Reply"]
  N --> P["③ Send request and wait for reply"]
  O --> Q["④ Reply"]
  P --> R["③ Send request and wait for reply"]
  Q --> S["④ Reply"]
  end
```
</details>

Figure 5-20. Connecting to and Communicating with a Protected Subsystem

Figure 5-21 summarizes the attributes and native NT services for manipulating port objects.

![](images/page_182_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Type"] --> B["Port"]
  A --> C["Object Body Attributes"]
  C --> D["Message queue\nSection handle"]
  D --> E["Services"]
  E --> F["Create connection port\nOpen port\nListen at port\nAccept/complete connection\nSend request\nReply\nSend request and wait for reply\nReply and wait for reply\nImpersonate client"]
```
</details>

Figure 5-21. Port Object

Handles to port objects, unlike most other NT object handles, cannot be inherited by a newly created process. If inheritance were allowed, the server would need to figure out which process was calling it each time it received a message. By disallowing inheritance, the server always knows which process is calling it on a particular channel, the server's processing overhead is thus reduced, and clients get faster service.

## 5.5.2 Types of LPC Message Passing

When a client process establishes a communication channel with a protected subsystem, it specifies which of three types of LPC message-passing techniques it wants to use:

Passing messages into the port object's message queue is a technique used for small messages.
Passing messages through a shared memory object is a technique used for larger messages.
Quick LPC is used exclusively by portions of the Win32 subsystem to achieve minimum overhead and maximum speed.

These three forms of message passing and the callback mechanism are the topics of the following subsections.

## 5.5.2.1 Copying a Message to a Port

The first and most common form of message passing bridges the address spaces of the client and the protected subsystem by copying a client's message to an intermediary location and then copying it into the subsystem's address space. The intermediary location it uses is a message queue in the communication port object.

As Figure 5-21 showed, each port object contains a queue of fixed-size message blocks. (Connection port objects contain a queue for connection requests, and communication port objects contain a queue for service requests.) When a client sends a message, the LPC facility copies it into one of the message blocks in the subsystem's port object. After the NT kernel context switches from the client to the subsystem process, a subsystem thread copies the message into the subsystem's address space and processes it. When the subsystem is ready to reply, it sends a message back to the client's communication port, as shown in Figure 5-22.

At any given time, the NT executive has access to either the client's address space or the subsystem's address space, but not both. However, like other objects, port objects are stored in system memory, so access to the message is not lost when the NT kernel context switches from the client process to the subsystem process.

![](images/page_184_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Client_Process["Client Process"]
  A["Client Communication Port"] -->|"① Send request for service and wait for reply"| B["Server Communication Port"]
  end
  subgraph Server_Process["Server Process"]
  C["Server Communication Port"] -->|"② Reply"| B
  end
  B --> A
```
</details>

Figure 5-22. Message-Copying LPC

When creating a port object, the LPC facility allocates memory for it from nonpaged pool, that is, system memory that is always resident. Because nonpaged pool is a finite system resource, the message blocks in a port object are necessarily limited both in size and in number. The size of a message block is 256 bytes, enough room to send most ordinary messages.

## 5.5.2.2 Passing a Message in Shared Memory

When a client needs to pass messages that are greater than 256 bytes in size, it cannot copy them to the server port's message queue. Instead, it must pass them through shared memory objects, whose size is limited only by the client's resource quota limits.

To pass messages by using shared memory, the client creates a shared memory object, called a section object. A section object (described in more detail in Chapter 6, “The Virtual Memory Manager”) is a block of shared memory that the LPC facility makes visible in the address spaces of both the client and the protected subsystem. $^{12}$  To send a large message, the client places it in the section object and then sends to the server's port a small message containing a pointer and size information about the larger message. After the NT kernel context switches to the subsystem process, the subsystem retrieves the information from the message block and then uses it to find the message in the section object, as Figure 5-23 illustrates.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">12. The LPC facility calls the VM manager to double-map the section object into both address spaces. To accomplish this, the VM manager uses virtual address aliasing, a capability that the processor must provide.</span></small>

Note that a client must decide when it first establishes a communication channel whether its messages will be large or small. If it expects them to be small, it doesn't ask for a section object, but if it expects at least one of its messages to be large, it requests the section object. As the figure shows, the section object is associated with the client's communication port. If the subsystem also expects its reply messages to be large, it can create a section object associated with its own communication port in which it stores the large replies when transmitting them back to the client.

![](images/page_185_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Client_Process ["Client Process"]
  A["Client Communication Port"] --> B["Service Queue"]
    B -.-> C["Message"]
  end

  subgraph Server_Process ["Server Process"]
  D["Connection Port"] --> E["Service Queue"]
    E -.-> F["Message"]
  end

  %% Connections
  C -->|"1 Place message in section object"| C
  C -->|"2 Send request for service and wait for reply"| E
  E -->|"3 Retrieve message from section object"| F
```
</details>

Figure 5-23. Shared Memory LPC

Using a section object means that the client must do a bit of extra work. The LPC facility does not assume any particular format for the section object, for example, so the client must manage the section object's memory itself, telling the subsystem the size of the last message and where it is stored within the section object. This bit of memory management makes passing messages via shared memory a little more complicated for the client than using the port object directly. However, it allows large messages to be accommodated without having to copy them multiple times. Copying a large amount of data from one address space to another can be a slow operation, and using shared memory avoids this processing overhead.

## 5.5.2.3 Callbacks

Under normal circumstances, a subsystem has several, possibly many, communication ports. Each one serves as a communication channel for one client process. To service the requests it receives on its various communication ports, the subsystem generally creates a pool of threads that wait to receive requests and process them; any of the subsystem threads can reply to any request. This gives the subsystem great flexibility but requires the LPC facility to maintain a careful scheme for identifying client callers and their messages so that it can reply to the correct client at the correct communication port.

To keep track of which client sent which message, each message contains the calling thread's client ID (an attribute of every thread object) and a serial number that the LPC facility assigns to each message. When the subsystem replies to a message, it records in its reply the client ID of the thread the reply is intended for and the serial number of the message to which it is replying. The LPC facility then verifies that a client with that client ID is waiting for a reply to that message number. If not, the LPC facility returns an error.

Sometimes, the subsystem might not be able to send a reply immediately. It might need to request more information from the client. The LPC facility provides a callback mechanism to accommodate this situation. Figure 5-24 on the next page illustrates a typical exchange. (Step 2 is the callback message.)

Typically a client sends a request and then waits for a reply. If the client supports callbacks, however, it can handle getting a request from the subsystem when it is expecting a reply. Using native LPC routines, the client can respond to the request and then continue waiting for the original reply.

Message-passing facilities on many operating systems do not have the NT executive's flexibility in the implementation of callbacks. For example, NT's LPC callback mechanism is completely symmetrical. Both the client and the server can issue callbacks to the other. Moreover, the LPC facility allows an arbitrary number of outstanding callbacks to exist at one time. In step 3 in Figure 5-24, for example, instead of replying to the server's callback, the client could have requested more information from the server regarding the server's callback. If so, the client would send a callback to the server and then wait for both a reply to its callback and a reply to its original request. In other words, step 2 can be repeated any number of times by either the client or the server, and the unresolved callbacks would “stack up” on both sides. One by one, each callback would be resolved by a reply until all the callbacks are resolved on both sides. When this happens, the server finally sends a reply to the client's original request, and the message exchange ends.

![](images/page_187_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Client_Process ["Client Process"]
  A["Client Communication Port"] -->|"① Send request for service and wait for reply"| B["Server Communication Port"]
  A -->|"② Reply with a request and wait for reply CALLBACK"| B
  A -->|"③ Reply to the callback and wait for reply to original request"| C["Server Communication Port"]
  A -->|"④ Reply to original request"| B
  end
  subgraph Server_Process ["Server Process"]
    D["Connection Port"] -.-> B
  B --> D
  end
```
</details>

Figure 5-24. Callbacks

## 5.5.2.4 Quick LPC

As you might imagine, Win32 is a high-use subsystem. Because it interacts with all applications running on Windows NT, it is likely to have many callers at any given time. Because of the subsystem's potential to be a performance bottleneck, its developers, along with Mark Lucovsky and Steve Wood, implemented quick LPC, an optimized form of LPC message passing for use by the Win32 subsystem. The Win32 subsystem's window manager and GDI component use quick LPC to minimize the time required for a round-trip LPC call from a client to the Win32 server.

Much of the overhead involved in using LPC message passing is in opening a handle to a port object and copying messages to and from the message queue. Even when a client uses shared-memory LPC, it sends a message to the message queue, which must be copied to the subsystem's address space.

In quick LPC, a client thread sends a message to the server's connection port to establish contact, indicating that it wishes to use quick LPC message passing to communicate. In response, the server creates three resources for the client:

- A dedicated server thread to handle this and subsequent requests
- 64 KB of shared memory (a section object) for passing messages
■ An event pair object

Thereafter, the client and server threads using quick LPC bypass ports altogether and pass their messages via shared memory. The event pair object, which contains one event for the client thread and one event for the server thread, provides an implicit synchronization mechanism. The client, for example, places a message in the section object and then sets the server's event while simultaneously waiting on its own event. The NT kernel awakens the dedicated server thread, and because the thread's only job is to service this one client thread, it knows immediately where to look for the message. When the server thread finishes processing the message, it sets the client's event and simultaneously waits on its own event. The communication continues in this way until the quick LPC connection is closed.

By eliminating the overhead of using the port object and the overhead of copying messages between the two processes' address spaces, quick LPC gives the Win32 subsystem a boost in performance. In addition, because a dedicated server thread is created to service every client thread, the subsystem avoids figuring out which client thread is calling it each time it receives a message. Using quick LPC, context switching from the client to the subsystem (or vice versa) becomes the delimiting factor in the performance of the message passing. And the NT kernel minimizes even this by giving these threads preference in scheduling.

So why limit the use of quick LPC message passing to the Win32 subsystem? If it's so fast, why not use this method for all forms of message passing on Windows NT? The answer is that quick LPC trades one type of system overhead for another. What it gains in speed, it loses in resource usage. Instead of maintaining a pool of threads, each of which can respond to numerous clients, quick LPC requires the subsystem to create a server thread for each client thread that calls it. Not only does this consume system memory (some of it nonpaged resident memory), but these dedicated threads spend half of their time waiting to be awakened by the client. Another resource cost is the use of the section object. In ordinary LPC, each process can create a section object for passing messages. If more than one thread in the process passes messages, the threads share a section object. In quick LPC, each thread has its own section object.

Some of these resource costs are mitigated by the fact that thread stacks and the section object memory are pageable and can be transferred to disk when memory usage is high. However, it would not be practical to use quick LPC for all message passing. Quick LPC is used only by the Window Manager and GDI components of the Win32 subsystem. The console and operating system components, as well as all other Windows NT subsystems, use normal LPC.

## 5.6 In Conclusion

The client/server model is a fundamental part of Windows NT's design, affecting not only how the system works, but also how applications run. It was originally selected for its flexibility in providing OS/2 and POSIX APIs within the same operating system but became the basis for the Win32 protected subsystem as well. Using the client/server model, MS-DOS and I6-bit Windows applications coexist peacefully with Win32, OS/2, and POSIX applications, and all applications can pass data to one another via the Clipboard. The client/server model also protects the different applications from one another and the protected subsystems from applications.

This chapter examined how Windows NT appears to users and to application programs. The next chapter takes a step downward, back into the fundamental workings of the NT executive and, specifically, its VM manager. Although different environment subsystems present whatever view of memory their applications expect, underneath the subsystems lies the NT executive's virtual memory system. The VM manager, the NT component that keeps all the applications and protected subsystems from bumping into each other, is the subject of the next chapter.