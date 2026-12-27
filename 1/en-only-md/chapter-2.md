# CHAPTER TWO

# SYSTEM OVERVIEW

An operating system is a computer program that provides an environment in which other computer programs can run, allowing them to easily take advantage of the processor and of I/O devices such as disks. Although a great convenience, an operating system is not strictly necessary for using computer hardware. In the early days of computing, technicians loaded programs into memory using antiquated input devices such as buttons and switches or paper tape. Then they manually entered a program's starting address and directed the computer to jump to it and begin executing. Modern computer users, however, have become accustomed to more sophisticated facilities.

Today's operating systems provide two fundamental services for users. First, they make the computer hardware easier to use. They create a “virtual” machine that differs markedly from the real machine. Indeed, the computer revolution of the last two decades is due, in part, to the success that operating systems have achieved in shielding users from the obscurities of computer hardware. In addition, programmers no longer need to rewrite an application for every computer they want to run it on.

Second, an operating system shares hardware resources among its users. One of the most important resources is the processor. A multitasking operating system, such as Windows NT, divides the work that needs to be done among processes, giving each process memory, system resources, and at least one thread of execution, an executable unit within a process. The operating system runs one thread for a short time and then switches to another, running each thread in turn. Even on a single-user system, multitasking is extremely helpful because it enables the computer to perform two tasks at once. For example, a user can edit a document while another document is printing in the background or while a compiler compiles a large program. Each process gets its work done, and to the user all the programs appear to run simultaneously.

In addition to sharing the processor, the operating system divvies up memory and regulates access to files and devices. Every operating system differs in the way it presents its virtual machine to users and in how it divides resources among them. The way in which Windows NT accomplishes this is the subject of the rest of this book.

The first section of this chapter examines the models that influenced the operating system's form. The second section takes a glimpse under the hood of the system, revealing its interior structure. The third section describes two additional system-wide architectures: internationalization and structured exception handling.

## 2.1 Windows NT Models

An operating system is a complex program, a layering of detail upon detail. Indeed, orchestrating these details, these bits and bytes, into a cohesive form is one of the most important tasks in creating a new operating system. A unifying model is required to ensure that the system can accommodate its required features without compromising its design goals.

What is an operating system model? The dictionary defines model as “a tentative description of a system or theory that accounts for all its known properties.” $^{1}$  An operating system model is a broad framework that unifies the many features and services the system provides and the tasks it performs.

The Windows NT design was guided by a combination of several models. Windows NT uses a client/server model to provide multiple operating system environments (initially, Windows, MS-DOS, OS/2, and POSIX) to its users, and it uses an object model to uniformly manage operating system resources and dispense them to users. A third model, symmetric multiprocessing (SMP), allows Windows NT to achieve maximum performance from multiprocessor computers.

## 2.1.1 Client/Server Model

Operating system code can be structured in a number of different ways. One approach, particularly common in smaller operating systems such as MS-DOS, organizes the operating system as a set of procedures and allows any procedure to call any other. This monolithic structure does not enforce data hiding in the operating system, and it embeds assumptions about how the system fits together throughout the operating system code. Extending such a system can be difficult work because modifying a procedure can introduce bugs in seemingly unrelated parts of the system.

In all but the simplest monolithic operating systems, applications are separated from the operating system itself. That is, the operating system code runs in a privileged processor mode (referred to as kernel mode in this book), with access to system data and to the hardware; applications run in a nonprivileged processor mode (called user mode), with a limited set of interfaces available and with limited access to system data. When a user-mode program calls a system service, the processor traps the call and then switches the calling thread to kernel mode. When the system service completes, the operating system switches the thread back to user mode and allows the caller to continue. The monolithic operating system structure with separate user and kernel processor modes is shown in Figure 2-1.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. American Heritage Dictionary, 2d ed. (Boston: Houghton Mifflin Company, 1985).</span></small>

A different structuring approach divides the operating system into modules and layers them one on top of the other. Each module provides a set of functions that other modules can call. Code in any particular layer calls code only in lower layers. On some systems, such as VAX/VMS or the old Multics operating system, hardware even enforces the layering (using multiple, hierarchical processor modes). Figure 2-2 on the next page illustrates one possible layered structure.

![](images/page_42_image_3.webp)

<details>
<summary>flowchart</summary>

This diagram illustrates the architecture of an Application Program and its interaction with System Services, showing how User Mode and Kernel Mode interact with Operating System Procedures.
</details>

Figure 2-1. Monolithic Operating System

![](images/page_43_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Application Program"] --> B["System Services"]
  C["Application Program"] --> B
  B --> D["File System"]
  D --> E["Memory and I/O Device Management"]
  E --> F["Processor Scheduling"]
  F --> G["Hardware"]
  E --> G
```
</details>

Figure 2-2. Layered Operating System

One advantage of a layered operating system structure is that each layer of code is given access to only the lower-level interfaces (and data structures) it requires, thus limiting the amount of code that wields unlimited power. This structure also allows the operating system to be debugged starting at the lowest layer, adding one layer at a time until the whole system works correctly. Layering also makes it easier to enhance the operating system; one entire layer can be replaced without affecting other parts of the system.

A third approach to structuring an operating system is the client/server model. The idea is to divide the operating system into several processes, each of which implements a single set of services—for example, memory services, process creation services, or processor scheduling services. Each server runs in user mode, executing a loop that checks whether a client has requested one of its services.$^{2}$ The client, which can be either another operating system component or an application program, requests a service by sending a message to the server. An operating system kernel (or microkernel) running in kernel mode delivers the message to the server; the server performs the operation; and the kernel returns the results to the client in another message, as illustrated in Figure 2-3.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. Some operating systems, such as Clouds and BiiN (see bibliography), operate differently, using the caller's thread to execute server code but switching address spaces prior to execution.</span></small>

The client /server approach results in an operating system whose components are small and self-contained. Because each server runs in a separate user-mode process, a single server can fail (and perhaps be restarted) without crashing or corrupting the rest of the operating system. Furthermore, different servers can run on different processors in a multiprocessor computer or even on different computers, making the operating system suitable for distributed computing environments.

The theoretical model shown in Figure 2-3 is an idealized depiction of a client/server system in which the kernel consists of only a message-passing facility. In reality, client/server systems fall within a spectrum, some doing very little work in kernel mode and others doing more. For instance, the Mach operating system, a contemporary example of the client/server architecture, implements a minimal kernel that comprises thread scheduling, message passing, virtual memory, and device drivers. Everything else, including various application programming interfaces (APIs), file systems, and networking, runs in user mode.

![](images/page_44_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  Client["Client Application"] --> MicroKernel["Microkernel"]
  Memory["Memory Server"] -.-> MicroKernel
  Network["Network Server"] -.-> MicroKernel
  Display["Display Server"] -.-> MicroKernel
  MicroKernel --> Hardware["Hardware"]
  MicroKernel -.-> Client
```
</details>

Figure 2-3. Client/Server Operating System

The structure of Windows NT borrows from both the layered model and the client/server model. The kernel-mode portion of Windows NT is called the NT executive. It comprises a series of components that implement virtual memory management, object (resource) management, I/O and file systems (including network drivers), interprocess communication, and portions of the security system. For the most part, these components interact with one another in a modular, rather than a layered, fashion. Each component calls the others through a set of carefully specified internal routines.

However, the layered operating system model comes into play in the NT executive's I/O system, described shortly, and in the bottommost portions of the NT executive: the NT kernel and the hardware abstraction layer (HAL). All other components of the NT executive are layered on these two components. The NT kernel performs low-level operating system functions, much like those found in microkernel, client/server operating systems—for example, thread scheduling, interrupt and exception dispatching, and multiprocessor synchronization. It also provides a set of routines and basic objects that the rest of the executive uses to implement higher-level constructs. Below the kernel is the HAL dynamic-link library (DLL), a layer of code that protects the kernel and the rest of the NT executive from platform-specific hardware differences. The HAL manipulates hardware directly.

As Figure 2-4 illustrates, Windows NT uses the client/server model primarily to provide APIs and the facilities that one ordinarily regards as an operating system environment. Although the Win32 protected subsystem (server) provides the user interface and is fundamental to the system's operation, the other servers “plug into” the executive and can be loaded on a mix-and-match basis, with several in operation at a time if desired. The servers communicate with application processes through a message-passing facility provided in the NT executive.

Using the client/server model has several benefits:

It simplifies the base operating system, the NT executive. One goal for Windows NT is to provide Win32, MS-DOS, 16-bit Windows, POSIX, and OS/2 APIs. Moving each API into a separate server removes conflicts and duplications from the executive and allows new APIs to be added easily.
It improves reliability. Each server runs in a separate process, partitioned into its own memory, and is thus protected from other processes. Furthermore, because the servers run in user mode, they cannot directly access hardware or modify memory in which the executive is stored.

It lends itself well to a distributed computing model. Because networked computers are based on a client/server model and use messages to communicate, local servers can easily send messages to remote machines on behalf of client applications. Clients need not know whether certain requests are being serviced locally or remotely.

![](images/page_46_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  UserMode["User Mode"] --> KernelMode["Kernel Mode"]
  KernelMode --> Executive["Executive"]
  Executive --> Hardware["Hardware"]
  subgraph Executive
    direction TB
    Win32Client["Win32 Client"] -.-> Exec
    Win32Subsystem["Win32 Subsystem"] -.-> Exec
    OS2Client["OS/2 Client"] -.-> Exec
    OS2Subsystem["OS/2 Subsystem"] -.-> Exec
    POSIXClient["POSIX Client"] -.-> Exec
    POSIXSubsystem["POSIX Subsystem"] -.-> Exec
  end
```
</details>

Figure 2-4. Windows NT's Client/Server Structure

## 2.1.2 Object Model

Bertrand Meyer, in his book Object-oriented Software Construction, characterizes operating systems as programs that “have no top.” $^{3}$  As with other large software systems, it is difficult to identify a single “main program” that drives an operating system. Therefore, instead of attempting to design such a system from the top down, object-oriented methodology focuses initially on the data that the software must manipulate to do its job. For an operating system, such data takes the form of system resources—files, processes, blocks of memory, and so on.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">3. Bertrand Meyer, Object-oriented Software Construction (Hertlordshire, United Kingdom: Prentice-Hall International, 1988), 47.</span></small>

The primary goal of designing a system around data is to create software that is easy (and cheap) to change. The importance of modifiability becomes evident when you consider the often-quoted statistic that 70 percent of software cost is attributable to maintenance. Software maintenance includes changes such as adding new features, modifying data formats, fixing bugs, and accommodating new hardware.

One way in which object-oriented software minimizes change is by hiding the physical representation of data within objects. An object is a data structure whose physical format is hidden behind a type definition. It embodies a set of formal properties (called attributes) and is manipulated by a set of services.

Although not strictly an object-oriented system (as Meyer defines it), Windows NT uses objects to represent system resources. Any system resource that can be shared by more than one process—including files, shared memory, and physical devices—is implemented as an object and manipulated by using object services. This approach lessens the impact of changes that will be made in the system over time. If a hardware change, for example, forces a change in the operating system, only the object that represents the hardware resource and the services that operate on the object must change; code that merely uses the object remains the same. Likewise, when the system needs to support new resources, a new object is created and added to the system without disturbing the existing code.

In addition to limiting the effects of change, building an operating system based on objects has some distinct advantages:

The operating system accesses and manipulates its resources uniformly. It creates, deletes, and refers to an event object in the same way it does a process object: by using object handles. And because each resource is an object, tracking resource usage is done simply by monitoring the creation and use of objects.
Security is simplified because all objects are protected in the same way. When someone tries to access an object, the security system intervenes and validates the operation, regardless of whether the object is a process, a section of shared memory, or a communication port.

\- Objects provide a convenient and uniform paradigm for sharing resources between two or more processes. Object handles are used to manipulate all types of objects. Two processes share an object when they each open a handle to it. The operating system can track how many handles are open to an object to determine whether the object is still in use. The operating system can then delete the object when it is no longer in use.

Chapter 3, “The Object Manager and Object Security,” describes the object manager, the NT executive component that implements and manages Windows NT objects.

## 2.1.3 Symmetric Multiprocessing

Multitasking is the operating system technique for sharing a single processor among multiple threads of execution. However, when a computer has more than one processor, the multitasking model must be upgraded to a multi-processing model. A computer that has two processors can execute two threads simultaneously. Thus, whereas a multitasking operating system appears to execute multiple threads at the same time, a multiprocessing operating system actually does it, executing one thread on each of its processors.

Multiprocessing operating systems fall into one of two categories, supporting either asymmetric or symmetric processing, as illustrated in Figure 2-5.

![](images/page_48_image_6.webp)

Figure 2-5. Asymmetric and Symmetric Multiprocessing

Asymmetric multiprocessing (ASMP) operating systems typically select the same processor (A, for example) to execute operating system code while other processors run only user jobs. Because operating system code runs on a single processor, ASMP operating systems are relatively easy to create by extending existing single-processor operating systems. ASMP operating systems are especially well suited to running on asymmetric hardware, such as a processor with an attached coprocessor or two processors that don't share all available memory. However, it's difficult to make ASMP operating systems portable. Hardware from different vendors (and even different versions of hardware from the same vendor) tends to vary in its type and degree of asymmetry. Either the hardware vendors must target their hardware for specific operating systems or the operating system must be substantially rewritten for each hardware platform.

Symmetric multiprocessing (SMP) systems, including Windows NT, allow the operating system to run on any free processor or on all processors simultaneously, sharing memory among them. This approach better exploits the power of multiple processors because the operating system itself can use a significant percentage of a computer's processing time, depending on the applications it is running. Executing the operating system on only one processor can tax that processor, leave others idle, and decrease the system's throughput; as the number of processors on the system increases, operating system activities are more likely to become a bottleneck. In addition to balancing the system load, SMP systems reduce downtime because operating system code can execute on other processors if one processor fails. Finally, because symmetric hardware is implemented similarly from vendor to vendor, it is possible to create a portable SMP operating system.

Unlike ASMP systems, SMP systems are usually designed and written from the ground up because they must adhere to strict coding guidelines to ensure correct operation. Resource contention and other performance issues are more complicated in multiprocessing systems than in ordinary operating systems and must be accounted for in the system's design.

Windows NT incorporates several features that are crucial to its success as a multiprocessing operating system:

The ability to run operating system code on any available processor and on multiple processors at one time. With the exception of its kernel component, which handles thread scheduling and interrupts, all operating system code can be preempted (forced to give up a processor) when a higher-priority thread needs attention.

- Multiple threads of execution within a single process. Threads allow one process to execute different parts of its program on different processors simultaneously.$^{4}$
- Server processes that use multiple threads to process requests from more than one client simultaneously.
- Convenient mechanisms for sharing objects between processes and flexible interprocess communication capabilities, including shared memory and an optimized message-passing facility.

Processes and threads are described in Chapter 4, “Processes and Threads,” and Windows NT servers are described in Chapter 5, “Windows and the Protected Subsystems.”

## 2.2 Windows NT Structure

The structure of Windows NT can be divided into two parts: the user-mode portion of the system (the Windows NT protected subsystems) and the kernel-mode portion (the NT executive). A detailed illustration of Windows NT is shown in Figure 2-6 on the next page.

Windows NT servers are called protected subsystems because each one resides in a separate process whose memory is protected from other processes by the NT executive's virtual memory system. Because the subsystems do not automatically share memory, they communicate by passing messages. The solid lines in Figure 2-6 represent paths that messages can take between clients and servers or between two servers. All messages pass through the executive, but for simplicity's sake, those paths are not shown in the figure.

As mentioned previously, the NT executive is an operating system engine capable of supporting any number of server processes. The servers give the NT executive its user and programming interfaces and provide execution environments for various types of applications. The following two sections take a closer look at the Windows NT structure.

## 2.2.1 Protected Subsystems

As the term “server” implies, each protected subsystem provides an API that programs can call. When an application (or another server) calls an API routine, a message is sent to the server that implements the API routine via the NT executive's local procedure call (LPC) facility, a locally optimized message-passing mechanism. The server replies by sending a message back to the caller.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">4. Note that in writing about multithreaded processes, it is often easier to state “a process executes” rather than “a thread within a process executes.” Therefore, this text occasionally refers to a process as requesting memory or generating an exception, but you should understand that in Windows NT, the actual agent of execution is always a thread within the process.</span></small>

![](images/page_51_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph Applications
  A["Logon Process"] --> B["Security Subsystem"]
  C["OS/2 Client"] --> D["OS/2 Subsystem"]
  E["Win32 Client"] --> F["Win32 Subsystem"]
  G["POSIX Client"] --> H["POSIX Subsystem"]
  end

  subgraph Servers
  B --> D
  D --> F
  F --> H
  end

  subgraph System Services
    I["Object Manager"] -.-> J["Hardware Abstraction Layer (HAL)"]
    K["Security Reference Monitor"] -.-> J
    L["Process Manager"] -.-> J
    M["Local Procedure Call Facility"] -.-> J
    N["Virtual Memory Manager"] -.-> J
  end

  subgraph Hardware
    O["I/O Manager\nFile Systems\nCache Manager\nDevice Drivers\nNetwork Drivers"]
  end

  subgraph User Mode
    P["Kernel Mode"]
  end

  subgraph Kernel
    Q["System Services"]
  end

  subgraph NT Executive
    R["Object Manager"]
    S["Security Reference Monitor"]
    T["Process Manager"]
    U["Local Procedure Call Facility"]
    V["Virtual Memory Manager"]
  end

  subgraph Hardware
    W["Hardware"]
  end

  A -.-> D
  D -.-> F
  F -.-> H
  H -.-> J
  J -.-> W

  style Logon Process fill:#f9f9f9,stroke:#333,stroke-width:2px
  style OS/2 Client fill:#f9f9f9,stroke:#333,stroke-width:2px
  style Win32 Client fill:#f9f9f9,stroke:#333,stroke-width:2px
  style POSIX Client fill:#f9f9f9,stroke:#333,stroke-width:2px
```
</details>

Figure 2-6. Windows NT Block Diagram

Windows NT has two types of protected subsystems: environment subsystems and integral subsystems. An environment subsystem is a user-mode server that provides an API specific to an operating system. When an application calls an API routine, the call is delivered through the LPC facility to the environment subsystem. The environment subsystem executes the API routine and returns the result to the application process by sending another LPC.

Windows NT's most important environment subsystem is the Win32 subsystem, which makes Microsoft's 32-bit Windows API available to application programs. In addition, the Win32 environment subsystem provides Windows NT's graphical user interface and controls all user input and application output. Windows NT also supplies a POSIX environment subsystem, an OS/2 environment subsystem, a I6-bit Windows subsystem, and an MS-DOS subsystem. (The latter two are not shown in Figure 2-6.) These subsystems provide APIs but use the Win32 subsystem to receive user input and to display output.

The remaining protected subsystems—the integral subsystems—are servers that perform important operating system functions. Several integral subsystems have come and gone during Windows NT's development, but one has remained throughout: the security subsystem. The security subsystem runs in user mode and records the security policies in effect on the local computer. For example, it keeps track of which user accounts have special privileges, which system resources are audited for access, and whether audit alarms or audit messages should be generated. In addition, the security subsystem maintains a database of information about user accounts, including account names, passwords, any groups the user belongs to for security purposes, and any special privileges the user owns. It also accepts user logon information and initiates logon authentication.

Several components of the Windows NT networking software are also implemented as integral subsystems. Two are worth mentioning here: the workstation service and the server service. Each of these services, as networking subsystems are often called, is a user-mode process that implements an API to access and manage the LAN Manager network redirector and server, respectively. The redirector is the network component responsible for sending (redirecting) I/O requests across a network when the file or device to be accessed is not local. The server sits on the remote machine and receives such remote requests. Both the LAN Manager redirector and the LAN Manager server are implemented as file system drivers—that is, as part of the NT I/O system, described shortly.

## 2.2.2 Executive

The NT executive is the kernel-mode portion of Windows NT and, except for a user interface, is a complete operating system unto itself. The executive consists of a series of components, each of which implements two sets of functions: system services, which environment subsystems and other executive components can call, and internal routines, which are available only to components within the executive. The interfaces are illustrated in Figure 2-7.

Although the executive provides API-like system services, it is fundamentally different from the environment subsystems. It does not run continually in a process of its own but instead runs in the context of an existing process by taking over an executing thread when important system events occur. For example, when a thread calls a system service and is trapped by the processor or when an external device interrupts the processor, the NT kernel gains control of the thread that was running. The kernel calls the appropriate system code to handle the event, executes it, and then returns control to the code that was executing before the interruption.

Executive components maintain independence from one another, each creating and manipulating the system data structures it requires. Because the interfaces between components are carefully controlled, it is possible to completely remove a component from the operating system and replace it with one that operates differently. As long as the new version implements all the system services and internal interfaces correctly, the operating system runs as before. Maintaining the operating system is also an easier task because the NT executive components interact in predictable ways.

![](images/page_53_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Manager"] --> B["Security Reference Monitor"]
  B --> C["Process Manager"]
  C --> D["Local Procedure Call Facility"]
  D --> E["Virtual Memory Manager"]
  E --> F["I/O Manager"]
  F --> G["File Systems\nCache Manager\nDevice Drivers\nNetwork Drivers"]
  G -.-> H["Kernel"]
  H -.-> I["Hardware Abstraction Layer"]
  style A fill:#fff,stroke:#333
  style E fill:#fff,stroke:#333
```
</details>

Figure 2-7. System Interfaces

The responsibilities of the executive components are listed here:

- Object manager. Creates, manages, and deletes NT executive objects, abstract data types that are used to represent operating system resources.
■ Security reference monitor. Enforces security policies on the local computer. It guards operating system resources, performing runtime object protection and auditing.
■ Process manager. Creates and terminates processes and threads. It also suspends and resumes the execution of threads and stores and retrieves information about NT processes and threads.
- Local procedure call (LPC) facility. Passes messages between a client process and a server process on the same computer. LPC is a flexible, optimized version of remote procedure call (RPC), an industry-standard communication facility for client and server processes across a network. (See Chapter 9, “Networking,” for more information.)
- Virtual memory (VM) manager. Implements virtual memory, a memory management scheme that provides a large, private address space for each process and protects each process's address space from other processes. When memory usage is too high, the VM manager transfers selected memory contents to disk and reloads the contents when they are used again, a practice known as paging.
- Kernel. Responds to interrupts and exceptions, schedules threads for execution, synchronizes the activities of multiple processors, and supplies a set of elemental objects and interfaces that the rest of the NT executive uses to implement higher-level objects.
I/O system. Comprises a group of components responsible for processing input from and delivering output to a variety of devices. The I/O system includes the following subcomponents:
☐ I/O manager. Implements device-independent input/output facilities and establishes a model for NT executive I/O.
☐ File systems. NT drivers that accept file-oriented I/O requests and translate them into I/O requests bound for a particular device.
☐ Network redirector and network server. File system drivers that transmit remote I/O requests to a machine on the network and receive such requests, respectively.

☐ NT executive device drivers. Low-level drivers that directly manipulate hardware to write output to or retrieve input from a physical device or network.

\- Cache manager. Improves the performance of file-based I/O by storing the most recently read disk information in system memory. The cache manager uses the VM manager's paging facility to automatically write modifications to the disk in the background.

Hardware abstraction layer (HAL). Places a layer of code between the NT executive and the hardware platform on which Windows NT is running. It hides hardware-dependent details such as I/O interfaces, interrupt controllers, and multiprocessor communication mechanisms. Rather than access hardware directly, NT executive components maintain maximum portability by calling the HAL routines when they need platform-dependent information.

Windows NT is a portable operating system, designed to limit the amount of code that relies on a particular hardware architecture. Some processor-specific code (for instance, Intel 486 or MIPS R4000) is required, however, and is located in the lowest layers of the NT kernel, with smaller portions located in the VM manager. These components, particularly the NT kernel, hide processor differences from the rest of the operating system.

Platform-dependent code—that is, code that relies on a particular manufacturer's implementation of a MIPS R4000 computer, for example—is located in the HAL and is provided by individual computer manufacturers. Device drivers contain device-specific code, of course, but they avoid processor-dependent and platform-dependent code by calling NT kernel routines and HAL routines.

## 2.2.3 A Brief Tour

With minor exceptions, Windows NT does not appear to be a unique new operating system from a user's point of view. It looks like Windows and runs Windows-based programs. Underneath its user interface, however, it is radically different. The following sections provide a whirlwind tour of how the various pieces of Windows NT fit together, beginning at its user interface and working downward into the NT executive.

## 2.2.3.1 Logon Session

Windows NT is a secure operating system that requires each user to establish an account and to log onto that account before access to the system is granted. Each user account has associated with it a security profile, which is a collection of security-related information stored in a system database. The security subsystem employs this information to verify that users are who they claim to be. The system components involved in logon are highlighted in Figure 2-8.

![](images/page_56_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Logon Process"] --> B["Security Subsystem"]
  B --> C["Win32 Subsystem"]
```
</details>

User Mode

Local Procedure Call (LPC) →

Figure 2-8. Logging On

A security system process, called a logon process, sits waiting for user input. Several logon processes can be active, each one monitoring a separate class of logon devices—for example, a keyboard/mouse combination or a network connection. A thread in the process detects when a user attempts to access the system and prompts the user for an account name and a password.

From there the logon process passes the user's information to the security subsystem, which checks the information against a security database. If the logon is authentic, the subsystem creates an object that uniquely identifies this user in all subsequent transactions. The object, called an access token, is the key to security in Windows NT: It determines which system resources the user's threads may access.

After the user's identity is established, the security subsystem creates a process, attaches the user's access token to it, and then passes the process to the Win32 subsystem, which runs the Win32 Program Manager in the process's address space. With that, the user has established a logon session. Windows NT supports both local and remote logons, and a server machine running Windows NT is likely to have numerous logon sessions active at the same time.

As soon as an interactive user successfully logs onto Windows NT, the Win32 subsystem takes control of the screen. In its first release, Windows NT looks like, and is compatible with, Windows 3.1, as depicted in Figure 2-9. With Windows NT, users can transparently run Win32 programs and 16-bit Windows programs, as well as MS-DOS, OS/2, and POSIX programs.

![](images/page_57_image_2.webp)

<details>
<summary>text_image</summary>

Program Manager
File Options Window Help
Main
File Manager Control Panel Print Manager Notepad Clipboard Viewer
Microsoft Excel MS-DOS In a Window POSIX Shell MS-DOS Prompt
Accessories Games
</details>

Figure 2-9. Windows NT's User Interface

## 2.2.3.2 Environment Subsystems

The Win32 environment subsystem provides Windows NT's user interface. It controls not only the video display but also the keyboard, the mouse, and other input devices attached to the machine. In addition, it is a server for Win32 applications, implementing the Win32 API.

Not all applications are Win32 applications, and the Win32 subsystem does not control the execution of non-Win32 applications. When the user runs an application that the Win32 subsystem does not recognize, the subsystem determines what type of application it is and then either calls another subsystem to run the application or calls code to initialize an MS-DOS environment in which to run the application. (See Figure 2-10.)

Each of the environment subsystems supplies an API that its client applications use. For example, the Win32 subsystem supplies 32-bit Windows API routines, and the OS/2 subsystem supplies OS/2 API routines. Applications cannot mix and match API routines from different subsystems because each environment subsystem operates differently. A file handle created by the Win32 subsystem does not translate to the POSIX subsystem, for example. Furthermore, such hybrid applications would not run on MS-DOS/Windows, POSIX, or OS/2 operating systems.

![](images/page_58_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph VDMs ["Virtual DOS Machines (VDMs)"]
    MS-DOS["MS-DOS Client"]
    Windows["16-Bit Windows Environment"]
  end

  subgraph User Modes ["User Mode"]
    OS2["OS/2 Client"]
    OS1["POSIX Client"]
    POSIX["POSIX Subsystem"]
  end

  subgraph Kernel Modes ["Kernel Mode"]
  OS2 --> OS1
  OS1 --> POSIX
  OS2 --> OS2Subsystem
  end

  MSDos["MS-DOS"] -->|"Graphical I/O"| Win32Subsystem["Win32 Subsystem"]
  OS1 --> Win32Subsystem
  POSIX --> Win32Subsystem
  OS1Subsystem --> Win32Subsystem
  OS2Subsystem --> Win32Subsystem
  OS1Subsystem --> Win32Subsystem
  OS2Subsystem --> Win32Subsystem
  Win32Subsystem --> Win32Subsystem
```
</details>

Figure 2-10. Environment Subsystems and Client Applications

MS-DOS and 16-bit Windows emulation are supplied by an environment subsystem called a virtual DOS machine (VDM), which provides a complete MS-DOS machine environment. MS-DOS and 16-bit Windows applications run within the context of VDM processes, which are unlike other environment subsystems in that multiple VDM processes can be running at one time. (See Chapter 5, “Windows and the Protected Subsystems,” for more information.)

Because the Win32 subsystem handles all video output, the other environment subsystems must direct the output of their applications to the Win32 subsystem for display. The VDM running 16-bit Windows applications translates the applications' output calls into Win32 calls and sends them in a message to the Win32 subsystem for display. The OS/2 and POSIX subsystems, as well as any VDMs running MS-DOS applications, direct their applications' character-mode output to the Win32 subsystem, which displays the output in character-mode windows, called consoles.

An environment subsystem can support many client applications. Each subsystem keeps track of its clients and maintains any global information that all the client applications share. Although several subsystems and VDMs might be running, Win32 is the only environment subsystem that makes itself visible. To the user, it appears that Windows runs all the applications.

## 2.2.3.3 Native Services

Environment subsystems implement their API routines by calling NT native services, the system services provided by individual components of the NT executive. The VM manager supplies memory allocation and deallocation services, for example, whereas the process manager provides services to create and terminate processes and threads. As Figure 2-11 illustrates, when a subsystem calls an NT native service, hardware detects the call and transfers control to the NT executive. The service then runs in kernel mode.

Because the native services are used by different environment subsystems, they must be general—even primitive. They must be flexible, without unnecessary built-in constraints. And they must not generate side effects that might conflict with the diverse needs of the environment subsystems.

One way in which the native services are flexible is in their ability to act on any process the caller specifies. The caller supplies a handle to a process, and the service operates on that process. For example, a subsystem can call a native service to create a thread or allocate memory for one of its client processes. Of course, most normal processes cannot perform such operations on other processes. Environment subsystems have powerful access tokens that grant them control over their clients.

![](images/page_59_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph System_Services["System Services"]
    direction TB
    ObjectManager["Object Manager"]
    SecurityReferenceMonitor["Security Reference Monitor"]
    ProcessManager["Process Manager"]
    LocalProcedureCallFacility["Local Procedure Call Facility"]
    VirtualMemoryManager["Virtual Memory Manager"]
  end

  subgraph Hardware_Abstraction_Layer["Hardware Abstraction Layer"]
    Kernel["Kernel"]
  end

  subgraph User_Mode["User Mode"]
    OS_2["OS/2 Subsystem"]
    Win32["Win32 Subsystem"]
    POSIX["POSIX Subsystem"]
  end

  subgraph Kernel_Mode["Kernel Mode"]
  ObjectManager --> SecurityReferenceMonitor
  SecurityReferenceMonitor --> ProcessManager
  ProcessManager --> LocalProcedureCallFacility
  LocalProcedureCallFacility --> VirtualMemoryManager
  end

  subgraph Hardware_Abstraction_Layer["Hardware Abstraction Layer"]
  Kernel --> Hardware_Abstraction_Layer
  end

  OS_2 -.-> System_Services
  Win32 -.-> System_Services
  POSIX -.-> System_Services
```
</details>

Figure 2-11. Native System Service Call

Protected subsystems, DLLs, and components of the NT executive are the primary users of NT native services. Applications that run on Windows NT are written to Win32, MS-DOS, 16-bit Windows, POSIX, and OS/2 programming interfaces, which are supplied by environment subsystems.

## 2.2.3.4 Objects

Many, perhaps most, NT native services are object services. That is, they perform some action on an object in the NT executive. A thread opens a handle to an object and then uses that handle when calling services to operate on the object.

Shareable resources, including processes, threads, files, and shared memory, are implemented as objects in the NT executive. This allows the operating system to take advantage of the similarities among resources and to use common code wherever possible in order to manage them. The NT object system is a focal point for several types of resource management tasks, such as resource naming, placing limits (called quotas) on the amount of resources each process can use, sharing resources between two processes, and securing resources against unauthorized access.

Environment subsystems frequently call object services to create, open a handle to, manipulate, or delete objects. For example, if the user starts a Win32 application—Microsoft Excel, for instance—the Win32 subsystem calls the NT process manager to create a process (the process in which Excel will run) and open a handle to it. The process manager, in turn, calls the object manager to create a process object and a thread object. Similarly, if the user saves a new Excel spreadsheet, the Win32 subsystem calls the NT I/O manager to create a file object that represents the file in which the spreadsheet is stored and to open a handle to the object. The I/O manager calls the object manager to do the job. Figure 2-12 on the next page illustrates.

Much of NT's resource management takes place when some process creates an object and/or opens a handle to an object. For example, when a process (in this case, the Win32 subsystem) creates an object, it can optionally give the object a name. Giving an object a name makes that object available for sharing by other processes. A process that wants to share the object simply retrieves the object's name by calling the NT object manager and then opens a handle to that object.

Objects are allocated from operating system memory. To keep any one process from using too much system memory, processes are charged a set amount of their quota each time one of their threads opens a handle to a particular type of object. If a process exhausts its quota, the object manager does not allow it to open any more object handles.

In addition to managing resources and facilitating resource sharing, the NT object system serves as a focal point for resource security. When a process opens a handle to an NT object, the NT security subsystem is activated. Each object has attached to it a little database, called an access control list (ACL), containing information regarding which processes can access the object and what they can do to it. When a process opens a handle to an object, it specifies the operations it wants to perform. For example, it might open a file for read access. The security system checks whether the process is allowed read access to the file object in question, and if so, the object manager returns an object handle containing read access. The caller can then use the handle to read from that particular file. If the caller also needs write access to the file, it can request both read and write access when it opens the first handle or it can open a second handle for write access. Because a process must open a handle to an object before it can do anything to it and because opening a handle invokes the security system, no process can bypass NT security.

![](images/page_61_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Win32 Subsystem"] -->|Create process| B["System Services"]
  A -->|Create file| B
  subgraph Kernel Components
    direction TB
    C["Kernel"]
    D["Hardware Abstraction Layer"]
    E["Object Manager"]
    F["Security Reference Monitor"]
    G["Process Manager"]
    H["Local Procedure Call Facility"]
    I["Virtual Memory Manager"]
    J["I/O Manager"]
    K["File Systems"]
    L["Cache Manager"]
    M["Device Drivers"]
    N["Network Drivers"]
  end
```
</details>

Figure 2-12. Creating NT Objects

## 2.2.3.5 Virtual Memory

Operating systems adopt different views of physical memory and require their programs to access memory in specified ways. In Windows NT, application programs run in an operating system environment that behaves like Windows, MS-DOS, POSIX, or OS/2. The challenge is to allow all the different types of applications to run without being rewritten and without bumping into each other in memory.

Each of Windows NT's environment subsystems provides a view of memory that corresponds to what its applications expect. Underneath the environment subsystems, the NT executive has its own memory structure, which the environment subsystems access by calling NT native services.

The NT memory architecture is a virtual memory system based on 32-bit addresses in a flat (linear) address space. A process's virtual address space is the set of addresses available for the process's threads to use. At runtime, the VM manager, with assistance from hardware, translates, or maps, the virtual addresses into physical addresses, where the data is actually stored. By controlling the mapping, the operating system can ensure that individual processes don't bump into one another or overwrite the operating system.

Each process's virtual address space is 4 gigabytes ($2^{32}$ bytes), with 2 gigabytes reserved for program storage and 2 gigabytes reserved for system storage. Four gigabytes (or even 2) is much larger than the amount of physical memory likely to be available on ordinary machines. When physical memory becomes full, the VM manager transfers, or pages, some of the memory contents to disk. Paging data to disk frees physical memory so that it can be used for other things. When a thread accesses a virtual address that has been paged to disk, the VM manager loads the information back into memory from disk. Virtual memory is described in greater detail in Chapter 6, “The Virtual Memory Manager.”

In Windows NT, the operating system resides in high virtual memory and the user's code and data reside in low virtual memory, as shown in Figure 2-13 on the next page. A user-mode thread cannot read or write to system memory directly.

A portion of the system memory, called nonpaged pool, is never paged to disk and is used to store some NT objects and other important data structures. Another portion of system memory, called paged pool, is paged to disk. All of user memory can be paged. (See Chapter 6, “The Virtual Memory Manager,” for more information.)

![](images/page_63_image_1.webp)

<details>
<summary>text_image</summary>

FFFFFFFh
System
(2 GB)
Nonpaged
Paged
80000000h
Resident Operating
System Code
Physical Addressing Range
7FFFFFFfh
User Code
and Data
(2 GB)
Paged
00000000h
</details>

Figure 2-13. NT Address Space Layout

## 2.2.3.6 I/O and File Systems

As with memory, environment subsystems provide whatever I/O facilities their applications expect. They implement those individual facilities by calling native NT I/O services.

The native I/O system uses an asynchronous I/O model, but it provides system services that allow environment subsystems to use either a synchronous or an asynchronous model. Asynchronous I/O allows a caller to request an I/O operation and then do other work while the device finishes transferring the data. The I/O system automatically notifies the caller when the I/O is complete so that the caller can do subsequent processing. Because I/O devices are generally much slower than processors, a program that does a lot of I/O can often improve its performance by using asynchronous I/O.

Windows NT supports multiple file systems, including the file allocation table (FAT) file system, the high-performance file system (HPFS), and a new file system called the NT file system (NTFS). NTFS extends the capabilities present in both the FAT file system and the HPFS to add the following new features:

- File system recovery that allows for quick restoration of disk-based data after a system failure.
The ability to handle (ridiculously) large storage media—up to  $2^{64}$  bytes, or approximately 17 billion gigabytes, in size.
■ Security features, including execute-only files.

Unicode filenames, which allow documents to be transferred from one computer to another internationally, without garbling filenames and pathnames. (See Section 2.3.1.)
■ Support for the POSIX operating system environment, including hard links, case-sensitive names, and information about when a file was last opened.
- Features for future extensibility, such as transaction-based operations to support fault tolerant applications, user-controlled version numbers for files, multiple data streams per file, flexible options for file naming and file attributes, and support for popular file servers.

The I/O manager allows device drivers and file systems (which it views as “device” drivers) to be loaded dynamically into and out of the system, based on the needs of the user. Drivers are modular and can be layered one on top of another, which, for example, allows different file systems to call the same floppy disk driver or hard disk driver to access files, as shown in Figure 2-14.

User Mode

![](images/page_64_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph Kernel_Mode["Kernel Mode"]
  A["Object Manager"] --> B["Security Reference Monitor"]
  A --> C["Process Manager"]
  A --> D["Local Procedure Call Facility"]
  A --> E["Virtual Memory Manager"]
  E --> F["I/O Manager"]
  end
  
  subgraph Kernel ["Kernel"]
  G["FAT File System Driver"] --> H["NTFS Driver"]
  G --> I["HPFS Driver"]
  H --> J["Floppy Disk Driver"]
  I --> K["Hard Disk Driver"]
  end
  
  F --> G
  F --> H
  F --> I
```
</details>

Figure 2-14. Layered Drivers

The layered driver model also provides the ability to insert additional drivers in the hierarchy. For example, logical file system drivers or fault tolerant drivers can occupy intermediate levels in the driver hierarchy.

Windows NT provides access to files on the LAN Manager network through a file system driver called the Windows NT redirector. The redirector accepts requests for remote files and directs them to a LAN Manager server on another machine.

## 2.3 Additional Windows NT Architectures

The tour thus far has not captured all the important elements of Windows NT. Indeed, coverage of many topics is deferred until later in this book, and other topics will be left for future writings. However, two topics in particular do not fit conveniently into any one component of the operating system (or any one chapter of this book) but are too important to omit. The first is Windows NT's internationalization support, which allows users located in many different countries to interact with the system in their native languages. It also gives application developers the tools they need to write international applications. The second topic is structured exception handling, a feature that is supplied in Microsoft C and bolstered by the NT kernel. It allows users to write robust applications. Windows NT, written mostly in Microsoft C, also uses the features of structured exception handling to make the operating system reliable.

Neither of these topics can be adequately presented in a few short pages. However, the following two sections give a glimpse of the issues surrounding internationalization and structured exception handling and summarize how both are addressed in Windows NT. Refer to the bibliography for sources of additional information.

## 2.3.1 Internationalization

With the widespread availability of jet travel and sophisticated telecommunications, the world is becoming a smaller and smaller place. Consequently, international markets are becoming increasingly important to the computing industry. International sales constitute an ever-larger slice of the applications market. The goal for Windows NT is to be a truly multilingual operating system, one that provides a solid foundation for developing and using international applications.

The user-visible aspects of international support appear in the Win32 control panel, shown in Figure 2-15.

![](images/page_66_image_1.webp)

<details>
<summary>text_image</summary>

International
Country	United States
Language	English (American)
Keyboard Layout	US
Measurement	English
List Separator
Date Format
10/7/92	Cchange
Wednesday, October 07, 1992
Currency Format
$1 22
($1 22)	Cchange...
Time Format
1 38 27 PM	Cchange...	Number Format
1,234 22	Cchange...
</details>

Figure 2-15. International Dialog Box

This dialog box has not changed from Windows 3.0. However, underneath the user interface, much has changed. International support is greatly streamlined in Windows NT, providing modular facilities for applications as well as for important system components such as the Win32 subsystem. The user interface to internationalization facilities will continue to evolve in future releases.

## 2.3.1.1 Locales

Different national or cultural markets, called locales, have different requirements for software. Chief among the requirements is to allow users to interact with the software in their native languages, using native conventions for representing data.

A locale consists of a language, a country, and a code set, the binary codes used to represent the characters of a particular language. (Windows ANSI is one such code set.) When installing Windows NT, the user selects a language to use and is assigned a default locale. The default locale gives the user culturally correct defaults for keyboard layout, sorting order, currency, and date and time formatting. The user can override any of these defaults.

Even more flexibility is desirable, however. In multilingual countries such as Canada, Switzerland, and Belgium, users require the ability to switch among two or more languages on a regular basis. Moreover, some companies, including Microsoft, have divisions in which several different languages are routinely spoken. Ideally, each user should be able to switch among locales at any time or to send data among locales without losing information. To accomplish this, applications (and in this case, Windows) must be separated into two pieces:

Code, which can be used in all locales
Data, which must be translated for different locales

In Windows, the data category consists of resources such as menus and messages. These resources are separated from the main body of the code and can be attached to or detached from Windows. When the user switches locales, the resource set changes to represent the new locale. Since the set of Windows resources is much smaller than Windows itself, many different resource sets can be loaded at installation time, allowing the user to switch between locales easily without loading new files from floppy disks. Moreover, a single Windows NT package can be shipped to all countries with localization support already built in. The only remaining task is to translate the resource files and the documentation.

To facilitate localization, Windows NT's Win32 subsystem provides a national language support (NLS) API that gives applications (and Windows NT) access to culturally correct string comparisons; collation tables for sorting the characters of different languages; date, time, and currency formatting routines; and routines for determining the locale that is in effect and the other locales present on the system. In addition, the NLS API provides routines to convert between the international code set used by Windows NT and other commonly used code sets. (More on this topic in the next section.) Both the Win32 subsystem and the C runtime library provide their own API routines based on NLS. Using these facilities allows applications to support localization without having to duplicate the substantial database (tables, code sets, and so on) required to do so.

## 2.3.1.2 Unicode

The lowest layer of localization support is in the representation of individual characters, the code sets. The United States has traditionally employed the ASCII (American Standard Code for Information Interchange) standard for representing data. For European and other countries, however, ASCII is not adequate because it lacks common symbols and punctuation. For example, the British pound sign is omitted, as are the diacritical marks used in French, German, Dutch, and Spanish.

The International Standards Organization (ISO) established a standard code set called LatinI (ISO standard 8859-1), which defines codes for all the European characters omitted by ASCII. Microsoft Windows uses a slight modification of LatinI called the Windows ANSI code set. Windows ANSI is a single-byte coding scheme because it uses 8 bits to represent each character. The maximum number of characters that can be expressed using 8 bits is 256 (28).

A script is the set of letters required to write in a particular language. The same script is often used for several languages. (For example, the Cyrillic script is used for both the Russian and Ukrainian languages.) Windows ANSI and other single-byte coding schemes can encode enough characters to express the letters of Western scripts. However, Eastern scripts such as Japanese and Chinese, which employ thousands of separate characters, cannot be encoded using a single-byte coding scheme. These scripts are typically stored using a double-byte coding scheme, which uses 16 bits for each character, or a multibyte coding scheme, in which some characters are represented by an 8-bit sequence and others are represented by a 16-bit, 24-bit, or 32-bit sequence. The latter scheme requires complicated parsing algorithms to determine the storage width of a particular character. Furthermore, a proliferation of different code sets means that a particular code might yield entirely different characters on two different computers, depending on the code set each computer uses.

To address the problem of multiple coding schemes and to accommodate a more comprehensive set of scripts, Windows NT employs the new Unicode standard for data representation. Unicode, a 16-bit character-coding scheme, can represent 65,536 (2 $^{16}$ ) characters. This is enough to include all languages in computer commerce today, as well as several archaic or arcane languages with limited applications (such as Sanskrit and, eventually, Egyptian hieroglyphics). Unicode also includes representations for punctuation marks, mathematical symbols, and a set of graphical characters called dingbats, $^{5}$  with plenty of room remaining for future expansion.

Unicode separates the “essence” of a character from the font and formatting information used to display it. Each code corresponds to one (and only one) character; font information is applied to Unicode characters to display them in various styles and shapes. Figure 2-16 illustrates the layout of scripts and symbols in Unicode.$^{6}$

Although the Win32 subsystem provides both ANSI and Unicode string API routines, Unicode is Windows NT's native code set. All character strings in the system, including object names, pathnames, filenames, and directory names, are represented with 16-bit Unicode characters. Even the Win32 subsystem converts any ANSI characters it receives to Unicode strings before manipulating them; it converts them back to ANSI, if necessary, upon exit from the system.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">5. I have attempted, unsuccessfully, to determine why these characters are called dinghats. If anyone knows the answer, please satisfy my curiosity by sending the information to me in care of Microsoft Press.</span></small>

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">6. Figure 2-16 was adapted from an illustration by Asmus Freytag, vice president of marketing for the Unicode Consortium.</span></small>

![](images/page_69_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["0000h"] --> B["ASCII"]
  B --> C["Arabic and Hebrew scripts"]
  C --> D["Indic scripts\nOthers"]
  D --> E["Chinese/Japanese/Korean symbols (Bopomofo, Hiragana, Katakana, Hangul, ...)"]
  E --> F["Unified Chinese/Japanese/Korean ideographs"]
  F --> G["Punctuation Math/technical symbols\nDingbats (graphical symbols)"]
  G --> H["Private application use"]
  H --> I["Compatibility zone"]
  I --> J["FFFFh"]
```
</details>

![](images/page_69_image_2.webp)

Future use

![](images/page_69_image_4.webp)

Provides compatibility with standard, non-Unicode character sets

Figure 2-16. Unicode Layout

Using Unicode removes all limitations on the set of characters that Windows NT can represent. Because Unicode establishes a unique code for every character of every script, Windows NT can ensure that the round-trip character translation, into and out of the system, is always accurate.

## 2.3.2 Structured Exception Handling

The second special architecture supported and used by Windows NT is called structured exception handling. Exceptions are synchronous errors or atypical events that cause the execution of code outside the normal flow of control. Unlike interrupts, which are generated from an external source, exceptions occur when a program executes a particular code sequence, and exceptions can be reproduced.

For example, when a program calls the C function malloc(), the typical result is that malloc() allocates memory and returns a pointer to it. The exceptional condition occurs when some problem, such as a lack of available memory, causes the allocation to fail. In this case, the function returns a NULL pointer.

Returning a special value to indicate an exception is a common but primitive form of exception handling and has some drawbacks. First, a programmer must religiously check the return value and either act on any errors or propagate them to a higher layer of software. If one layer omits the check, bugs can surface in unrelated parts of the program. Second, the code becomes cluttered with If...Then...Else clauses that handle the atypical, rather than the typical, case. Third, information about why the operation went wrong might not be easily available to the code that must address the problem.

Exceptions can be detected by either hardware or software. For example, hardware generally detects divide-by-zero exceptions, whereas software detects memory access violations. Structured exception handling is the method used in Windows NT for processing both hardware and software exceptions, using the control structure (hence the name) of a programming language. Structured exception handling allows any block of code to determine what type or types of exceptions it wants to guard against and to register a special code sequence (the exception handler) that is executed if such exceptions occur within the guarded block of code.

The following code is a simple routine written in Microsoft C that includes an exception handler. It is a modified version of the standard C library function strlen(), which returns the length of a null-terminated string.

```c
/* safelen: return valid length of string s.
    even if the string pointer was bad */

int safelen(char *s)
{
    int count = 0;

    try {
        while (*s++ != '\0')
            /* possible access violation */
                count++;
        return (count);
    }
    except (GetExceptionCode() == ACCESS_VIOLATION ?
                                EXCEPTION_EXECUTE_HANDLER :
                                EXCEPTION_CONTINUE_SEARCH)
        {
        /* pointer was bad or string was not terminated */
            return (count);
        }
}
```

The normal strlen() function merrily plods through memory one character at a time until it finds a NULL character. But if the string is not null-terminated or if the string pointer is invalid, strlen() can terminate unexpectedly with an access violation exception.

This modified version of the code captures the exception and returns a valid value (not necessarily correct, merely valid), rather than terminating the program. The new C keyword, try, is used to mark the beginning of the block of code that might cause an access violation. If an exception occurs within this block, control is transferred to the except keyword, which is followed (in parentheses) by an exception filter. The exception filter allows the programmer to specify execution of the exception handler only for selected types of exceptions. If the exception filter resolves to TRUE, the exception handler—the return (count) statement, in this case—executes. Exception filters are powerful because they can access local data and can be of arbitrary complexity. They allow the exception handler to be executed under precise conditions. The transfer of control to an exception handler is called raising an exception. Notice how the error handling code is removed from the main line of the program.

Each block of code can have a separate exception handler, and exception handlers can even be nested within one another. When an exception occurs, the exception filter can test the type of exception and conditionally tell the operating system to execute the exception handler, continue the program, terminate the program, or look for an exception handler in an enclosing block of code.

Operating system exceptions aren't the only exceptions to which applications might want to respond. Applications can generate an exception using the Win32 API routine RaiseException(), causing control to transfer to a registered exception handler. The operating system supports this operation by registering exception handlers and searching for them in the proper order when exceptions are raised. If no exception handler takes care of the problem, the operating system terminates the program that caused the error. Windows NT's exception-handling facility is not language specific; a single mechanism is used across all languages. Each language defines how the underlying exception-handling mechanism is exposed.

Another type of exception handler, known as a termination handler, lets an application ensure that a particular block of code always executes, even if a guarded block of code terminates in an unexpected way. Termination handlers often contain code that frees allocated resources so that if a procedure terminates unexpectedly, the resources it allocated are released back to the system. The following is a Win32 code fragment illustrating the purpose of a termination handler:

```c
/* allocate and initialize a
    global critical section object */
    .
    .
    .
LPSTR Buffer;
Buffer = NULL;

/* enter the critical section and
    allocate a buffer */
try {
    EnterCriticalSection(&CriticalSection)
    Buffer = LocalAlloc(LMEM_FIXED, 10);
    if(!Buffer) {
        return;
    }
    strcpy(Buffer, "Hello");
}
finally {
/* always leave the critical section and
    free the allocated buffer */
    if(Buffer != NULL)
        LocalFree(Buffer);
    LeaveCriticalSection(&CriticalSection);
}
    .
    .
    .
```

A critical section is a Win32 synchronization object that ensures that one and only one thread can execute a particular block of code at a time. In this example, a thread gains access to the critical section, allocates a buffer, and then modifies the buffer. If something goes awry (an unhandled exception, perhaps) and causes the routine to terminate while the thread is in the critical section, any other thread waiting to acquire the resource will be perpetually blocked. Furthermore, the buffer that the thread allocated will be lost, with the operating system unable to recover it. (Developers often refer to these types of errors as memory leaks. If too many occur, available memory gradually “drains away.”) The termination handler ensures that the thread releases the critical section object and frees the buffer. Termination handlers always execute when the flow of control leaves the body of the try...finally block no matter how the exit occurs.

Exception handlers and termination handlers can be used separately or in combination to achieve robust behavior in any application. Windows NT uses both to ensure robust behavior at all levels of the system.

## 2.4 In Conclusion

There you have it—some of the highlights of Windows NT. It is a symmetric multiprocessing operating system base that supports multiple operating system environments. Windows NT has a Windows graphical user interface and runs Win32, 16-bit Windows, MS-DOS, POSIX, and OS/2 programs. It employs advanced operating system principles such as virtual memory, preemptive multitasking, structured exception handling, and operating system objects. It is secure, powerful, reliable, and flexible. It has the kind of capabilities that once were found only in mainframe and minicomputer operating systems. In other words, Windows NT is an express locomotive squeezed into a skateboard-sized package—it could very well represent the future of desktop computing. But you can judge for yourself. The following chapters of this book flesh out the details of Windows NT, beginning with objects—its means for representing, managing, and securing its resources.