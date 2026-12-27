# CHAPTER ONE

# THE MISSION

In the world of operating systems, the wheels of progress turn slowly. Operating systems take years to develop. Once complete, they remain lifeless until applications are written to exploit their capabilities. Even after applications exist, people must learn how to use them through documentation, training, and experience. This, coupled with the delays common in developing applications for operating systems, means that ordinary users often own and use 10- or 20-year-old operating system technology.

While operating systems await acceptance, hardware technology marches forward. Computers with faster processors, more memory, and even multiple processors become commonplace, while operating system developers scurry to extend their existing systems to take advantage of the new features.

The Intel 80386 and 80-186 chips, along with many other popular processors, are known as complex instruction set computers (CISC). Their chief characteristic is a large number of machine instructions, each of which is elaborate and powerful. In the last few years, Intel has made major advances in the speed and power of its processors, and other manufacturers have developed multiprocessor machines based on the Intel CISC technology.

In the mid-1980s, the hardware industry created another type of processor architecture called reduced instruction set computers (RISC). RISC chips differ from CISC chips primarily in the small number of simple machine instructions RISC chips provide. Because of the simplicity of their instruction sets, the RISC processors run at increased clock speeds and achieve very fast execution times.

In both the CISC and RISC arenas, promising processor technologies have emerged rapidly. Microsoft saw that in order to exploit these and other hardware advances, it needed to produce an operating system for the 1990s—one that was portable and able to move easily from one hardware platform to another. Although Microsoft and IBM created the OS/2 operating system in the 1980s, Microsoft recognized that the system had many shortcomings, the most obvious being that OS/2 is not portable. It was written in assembly language to run on single-processor, Intel 80286 computers. Rather than try to overhaul the OS/2 system software, Microsoft decided to build a new, portable operating system from the ground up.

## 1.1 An Operating System for the 1990s

In the fall of 1988, Microsoft hired David N. Cutler (“Dave”) to lead a new software development effort: to create Microsoft’s operating system for the 1990s. Dave, a well-known architect of minicomputer systems,$^{1}$ quickly assembled a team of engineers to design Microsoft’s new technology (NT) operating system. Early in 1989, Bill Gates and key Microsoft strategists met to review the operating system specifications Dave Cutler’s group had defined. Their plans identified these primary market requirements for the new operating system:

Portability Hardware advancements occur quickly and often unpredictably. RISC processors represent a great departure from traditional CISC technology, for example. Writing NT in a portable language would allow it to move freely from one processor architecture to another.

Multiprocessing and Scalability Applications should be able to take advantage of the broad range of computers available today. For example, computers with more than one processor appear on the market regularly, but few existing operating systems can fully employ them. Making NT a scalable, multiprocessing operating system would allow a user to run the same application on single-processor and multiprocessor computers. At the high end, the user could run several applications simultaneously at full speed, and compute-intensive applications could deliver improved performance by dividing their work among several processors.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. Prior to his work at Microsoft, Dave Cutler was a senior corporate consultant at Digital Equipment Corporation and had spent 17 years there developing a number of operating systems and compilers, including the VAX/VMS operating system, the MicroVAX I workstation and operating system, the RSX-11M operating system running on DEC's PDP-II machine, and the VAX PL-1 and VAX C language compilers.</span></small>

Distributed Computing With the increasing availability of personal computers in the 1980s, the nature of computing was irrevocably altered. Where once a single, large mainframe computer served an entire company, smaller and cheaper microcomputers proliferated and are now standard issue for rank-and-file employees. Enhanced networking capabilities allow the smaller computers to communicate with one another, often sharing hardware resources such as disk space or processing power (in the form of file servers, print servers, or compute servers). To accommodate this change, developers of the NT system would build networking capabilities directly into the operating system and would provide the means for applications to distribute their work across multiple computer systems.

POSIX Compliance In the mid-to-late 1980s, U.S. government agencies began specifying POSIX as a procurement standard for government computing contracts. POSIX, an acronym rather loosely defined as “a portable operating system interface based on UNIX,” refers to a collection of international standards for UNIX-style operating system interfaces. The POSIX standard (IEEE Standard 1003.1–1988) encourages vendors implementing UNIX-style interfaces to make them compatible so that programmers can move their applications easily from one system to another. To meet the government’s POSIX procurement requirements, NT would be designed to provide an optional POSIX application execution environment.

Government-Certifiable Security In addition to POSIX compliance, the U.S. government also specifies computer security guidelines for government applications. Achieving a government-approved security rating allows an operating system to compete in that arena. Of course, many of these required capabilities are advantageous features for any multiuser system. The security guidelines specify required capabilities such as protecting one user's resources from another's and establishing resource quotas to prevent one user from garnering all the system resources (such as memory).

The initial target for NT security is the so-called Class C2 level, defined by the U.S. Department of Defense as providing “discretionary (need-to-know) protection and, through the inclusion of audit capabilities, for accountability of subjects and the actions they initiate.” $^{2}$  This means that the owner of a system resource has the right to decide who can access it and that the operating system can detect when data is accessed and by whom. U.S. government security levels extend from level D (least stringent) to level A (most stringent), with levels B and C each containing several sublevels. Although NT would initially be written to support the C2 security level, enhancements in future releases could meet the more stringent requirements of higher security levels.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. Department of Defense Trusted Computer System Evaluation Criteria, DoD 5200.28-STD, December 1985.</span></small>

With these market requirements in place, the NT development team had its mission: to create Microsoft's operating system for the 1990s. Originally, the plan also called for NT to have an OS/2-style user interface and to provide the OS/2 application programming interface (API) as its primary programming interface. Midway through the development of the system, however, Microsoft Windows version 3.0 hit the market and was an instant success, in contrast to OS/2, which had not caught on with large numbers of users.

Recognizing this marketplace mandate and the complexities involved in enhancing and supporting two incompatible operating systems, Microsoft decided to alter its course and direct its energies toward a single, coherent operating system strategy. The strategy is to produce a family of Windows-based operating systems that spans computers from the smallest notebooks to the largest multiprocessor workstations. Windows NT, as the next-generation Windows system is named, takes its place at the high end of the Windows family. It sports a Windows graphical user interface and is Microsoft's first Windows-based operating system to supply the Win32 API, a 32-bit programming interface for new application development. The Win32 API makes advanced operating system capabilities available to applications through features such as multithreaded processes, synchronization, security, I/O, and object management.

Windows NT does not exist in a vacuum. It can interoperate with other Microsoft systems, with the Apple Macintosh, and with UNIX-based operating systems on a Microsoft LAN Manager or other network. A sample configuration appears in Figure 1-I.

The servers in this configuration can provide operating system facilities, such as file services, print services, or system management functions, or they can provide application facilities, such as database services. An application might even interact with the server on a user's behalf without the user's knowledge. When configured as a server, Windows NT works as a multiuser operating system, servicing the needs of numerous users on a network. Each workstation can support one interactive user and multiple remote users, with each user (or application) required to log on before accessing the system.

SERVERS

![](images/page_30_image_2.webp)

WORKSTATIONS

Figure 1-1. Connecting Multiple Systems

## 1.2 Design Goals

The software design of Windows NT required some serious thinking. In order for the system to fulfill its market requirements, it was crucial that complex features such as POSIX compliance and security be incorporated from the beginning.

Before they began writing the several hundred thousand lines of code that Windows NT would eventually comprise, the system's designers carefully constructed a set of software design goals. Such design goals facilitate making the thousands of ancillary decisions that determine the internal structure of a large software project. When two proposed design options conflict, the design goals help establish which is best. The following are the Windows NT design goals:

■ Extensibility. The code must be written to comfortably grow and change as market requirements change.
- Portability. As dictated by market goals, the code must move easily from one processor to another.
- Reliability and robustness. The system should protect itself from both internal malfunction and external tampering. It should behave predictably at all times, and applications should not be able to harm the operating system or its functioning.

- Compatibility. Although Windows NT should extend existing technology, its user interface and APIs should be compatible with existing Microsoft systems.
■ Performance. Within the constraints of the other design goals, the system should be as fast and responsive as possible on each hardware platform.

The following sections discuss the Windows NT design goals in more detail and describe their effect on the final form of the operating system.

## 1.2.1 Extensibility

Operating systems invariably change over time. The changes usually present themselves incrementally in the form of new features: for example, support for a new hardware device, such as a CD-ROM reader; the ability to communicate over a new type of network; or support for up-and-coming software technologies, such as graphical user interfaces or object-oriented programming environments.

Ensuring the integrity of the Windows NT code as the operating system changes over time was a primary design goal. For the Mach operating system developed at Carnegie-Mellon University, Dr. Richard Rashid and his colleagues took a unique approach to this problem by creating an operating system base that provides primitive operating system capabilities. Application programs called servers $^{3}$ provide additional operating system capabilities, including full-featured APIs. The base portion of the system remains stable, while the servers are enhanced or new ones are created as requirements change.

Windows NT borrows from this design and consists of a privileged executive and a set of nonprivileged servers called protected subsystems. The term privileged refers to a processor's modes of operation. Most processors have a privileged mode (or perhaps several), in which all machine instructions are allowed and system memory is accessible, and a nonprivileged mode, in which certain instructions are disallowed and system memory is inaccessible. In Windows NT terminology, the privileged processor mode is called kernel mode and the nonprivileged processor mode is called user mode.

Usually an operating system executes only in kernel mode, and application programs execute only in user mode except when they call operating system services. Windows NT's design is unique, however, because its protected subsystems execute in user mode like applications do. This structure allows protected subsystems to be modified or added without affecting the integrity of the executive. (See Chapter 5, "Windows and the Protected Subsystems," for more information.)

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">3. This type of server refers to a process on a local computer and should not be confused with separate computers on a network that provide file services or network services. See Chapter 2 for more information.</span></small>

In addition to protected subsystems, Windows NT includes numerous other features to ensure its extensibility:

A modular structure. The executive comprises a discrete set of individual components that interact with one another only through functional interfaces. New components can be added to the executive in a modular way, accomplishing their work by calling the interfaces supplied by existing components.
The use of objects to represent system resources. Objects, abstract data types that are manipulated only by a special set of object services, allow system resources to be managed uniformly. Adding new objects does not undermine existing objects or require existing code to change. (See Chapter 3, “The Object Manager and Object Security,” for more information.)
- Loadable drivers. The Windows NT I/O system supports drivers that can be added to the system as it runs. New file systems, devices, and networks can be supported by writing a device driver, file system driver, or transport driver and loading it into the system. (See Chapter 8, “The I/O System,” and Chapter 9, “Networking,” for more information.)
A remote procedure call (RPC) facility, which allows an application to call remote services without regard to their locations on the network. New services can be added to any machine on the network and can be immediately available to applications on other machines on the network. (See Chapter 9, “Networking,” for more information.)

## 1.2.2 Portability

The second design goal, code portability, is closely related to extensibility. Extensibility allows an operating system to be easily enhanced, whereas portability enables the entire operating system to move to a machine based on a different processor or configuration, with as little recoding as possible. Although operating systems are often described as either “portable” or “nonportable,” portability is not a binary state, but a matter of degree. The crucial question is not whether software will port (most will, eventually), but how difficult it is to port.

Writing an operating system that is easy to port is similar to writing any portable code—you must follow certain guidelines. First, as much of the code as possible must be written in a language that is available on all machines to which you want to port. Usually this means that you must write your code in a high-level language, preferably one that has been standardized. Assembly language code is inherently nonportable, unless you plan to port only to machines with upwardly compatible machine instructions (such as moving from the Intel 80386 to the Intel 80486, for example).

Second, you should consider to which physical environments you want to port your software. Different hardware imposes different constraints on an operating system. For example, an operating system built on 32-bit addresses could not be ported (except with enormous difficulty) to a machine with 16-bit addresses.

Third, it's important to minimize, or eliminate wherever possible, the amount of code that interacts directly with the hardware. Hardware dependencies can take many forms. Some obvious dependencies include directly manipulating registers and other hardware structures or assuming a particular hardware configuration or capacity.

Fourth, whenever hardware-dependent code cannot be avoided, it should be isolated to a few easy-to-locate modules. Hardware-dependent code should not be spread throughout the operating system. These last two guidelines work hand in hand. For example, you can hide a hardware-dependent structure within a software-defined, abstract data type. Other modules of the system manipulate the data type rather than the hardware by using a set of generic routines. When the operating system is ported, only the data type and the generic routines that manipulate it must be changed.

Windows NT was designed for easy porting. Some of its features include the following:

\- Portable C. Windows NT is written primarily in the C language,$^{3}$ with extensions for Windows NT's structured exception handling architecture. The developers selected C because it is standardized and because C compilers and software development tools are widely available. In addition to C, small portions of the system were written in C++, including the graphics component of the Windows environment and portions of the networking user interface. Assembly language is used only for parts of the system that must communicate directly with the hardware (the trap handler, for example) and for components that require optimum speed (such as multiple precision integer arithmetic). However, nonportable code is carefully isolated within the components that use it.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">4. ANSI Standard X3.159-1989.</span></small>

- Processor isolation. Certain low-level portions of the operating system must access processor-dependent data structures and registers. However, the code that does so is contained in small modules that can be replaced by analogous modules for other processors.
- Platform isolation. Windows NT encapsulates platform-dependent code inside a dynamic-link library known as the hardware abstraction layer (HAL). Platform dependencies are those that vary between two vendors' workstations built around the same processor—for example, the MIPS R4000. The HAL abstracts hardware, such as caches and I/O interrupt controllers, with a layer of low-level software so that higher-level code need not change when moving from one platform to another.

Windows NT was written for ease of porting to machines that use 32-bit linear addresses and provide virtual memory capabilities. It can move to other machines as well, but at a greater cost.

## 1.2.3 Reliability

Reliability was a third design goal for the Windows NT code. Reliability refers to two different but related ideas. First, an operating system should be robust, responding predictably to error conditions, even those caused by hardware failures. Second, the operating system should actively protect itself and its users from accidental or deliberate damage by user programs.

Structured exception handling is a method for capturing error conditions and responding to them uniformly. It is Windows NT's primary defense against errors in software or hardware. Either the operating system or the processor issues an exception whenever an abnormal event occurs; exception handling code, which exists throughout the system, is automatically invoked in response to the condition, ensuring that no undetected error wreaks havoc on user programs or on the system itself. (See Chapter 2, "System Overview," for more information.)

Robustness is further enhanced by other features of the operating system:

A modular design that divides the executive into a series of orderly packages. The individual system components interact with one another through carefully specified programming interfaces. A component such as the memory manager, for example, could be removed in one piece and replaced by a new memory manager that implements the same interfaces. (See Chapter 2, “System Overview,” for more information.)
A new file system designed for Windows NT, called the NT file system (NTFS). NTFS can recover from all types of disk errors, including errors that occur in critical disk sectors. It uses redundant storage and a transaction-based scheme for storing data to ensure recoverability.

The following features of Windows NT protect it from external assault:

A U.S. government-certifiable security architecture, which provides a variety of security mechanisms, such as user logon, resource quotas, and object protection. (See Chapter 5, “Windows and the Protected Subsystems,” for more information.)
Virtual memory, which furnishes every program with a large set of addresses that it can use. When a program accesses these virtual addresses, the memory manager maps, or translates, them into actual memory locations. Because it controls the placement of every program in memory, the operating system prevents one user from reading or modifying memory occupied by another user, unless the two users explicitly share memory. (See Chapter 6, “The Virtual Memory Manager,” for more information.)

## 1.2.4 Compatibility

Software compatibility, the fourth design goal for Windows NT code, is a complicated subject. In general, compatibility refers to an operating system's ability to execute programs written for other operating systems or for earlier versions of the same system. For Windows NT, the compatibility theme takes several forms.

Defining this theme is the issue of binary compatibility versus source-level compatibility of applications. Binary compatibility is achieved when you can take an executable program and run it successfully on a different operating system. Source-level compatibility requires you to recompile your program before you can run it on the new system.

Whether a new operating system is binary compatible or source-code compatible with an existing system depends on several things. Foremost among them is the architecture of the new system's processor. If the processor uses the same instruction set (with extensions, perhaps) and the same size memory addresses as the old, then binary compatibility can be achieved.

Binary compatibility is not as easy between processors based on different architectures. Each processor architecture ordinarily carries with it a unique machine language. This means that cross-architecture, binary compatibility can be achieved only if an emulation program is provided to convert one set of machine instructions to another. Without an emulator, all applications moving from the old architecture to the new must be recompiled and relinked (and likely debugged).

Through use of protected subsystems, Windows NT provides execution environments for applications other than its primary programming interface—the Win32 API. When running on Intel processors, Windows NT's protected subsystems supply binary compatibility with existing Microsoft applications, including MS-DOS, 16-bit Windows, OS/2, and LAN Manager. On the MIPS RISC processors, binary-level compatibility is achieved for MS-DOS, 16-bit Windows, and LAN Manager applications (using an emulator). Windows NT also provides source-level compatibility with POSIX applications that adhere to the POSIX operating system interfaces defined in IEEE Standard I003.1.

In addition to compatibility with programming interfaces, Windows NT supports existing file systems, including the MS-DOS file system (FAT), the OS/2 high-performance file system (HPFS), the CD-ROM file system (CDFS), and the new, recoverable NT file system (NTFS).

## 1.2.5 Performance

Windows NT's final design goal was to achieve great performance. Compute-intensive applications such as graphics packages, simulation packages, and financial analysis packages require rapid processing in order to give the user good response times. Fast hardware is not enough to achieve good performance, however. The operating system must also be fast and efficient.

Ensuring good performance was a goal throughout Windows NT's development. The following process helped achieve that goal:

Each component of Windows NT was designed with an eye toward performance. Performance testing and modeling were done for the parts of the system that are critical to performance. System calls, page faults, and other crucial execution paths were carefully optimized to ensure the fastest possible processing speeds. (See Chapter 6, “The Virtual Memory Manager,” and Chapter 7, “The Kernel,” for more information.)
The protected subsystems (servers) that perform operating system functions must frequently communicate with one another and with client applications. To guarantee that this communication does not hinder the servers' performance, a high-speed message-passing mechanism called the local procedure call (LPC) facility was included as an integral part of the operating system. (See Chapter 4, "Processes and Threads," for more information.)
Each protected subsystem that provides an operating system environment (environment subsystem) was carefully designed to maximize the speed of frequently used system services. (See Chapter 5, “Windows and the Protected Subsystems,” for more information.)
- Crucial components of Windows NT's networking software were built into the privileged portion of the operating system to achieve the best possible performance. Although they are built-in, these components can also be loaded and unloaded from the system dynamically. (See Chapter 9, “Networking,” for more information.)

## 1.3 The Team

At one time, it was possible for a handful of people to lock themselves away, emerging with an operating system in a few frenzied months. But times have changed.

Modern operating systems must satisfy a myriad of new hardware requirements, such as supporting multiple network protocols, multiple processors, multiple file systems, and an ever-increasing number of I/O devices. In addition to these new demands, a system is considered unusable unless it arrives with a multitude of software, including libraries, a graphical user interface, tools, and applications—not to mention documentation.

The group that designed the NT executive and its first protected subsystems was rather small—about 10 people at the beginning, growing to perhaps 40 or 50 later in the project. This book will introduce some of the operating system's designers and implementers. These individuals, although key to the project, could never have succeeded without many others. The contributors to Windows NT tools, applications, and device drivers, those responsible for porting Windows NT, and a host of software testers, program managers, marketing personnel, and support staff comprise a group of over 200 people. Ultimately, the creation of Windows NT was an enormous, multigroup effort.

## 1.4 The Rest of the Book

The next chapter begins with a grand overview of Windows NT and the models on which it is based and a summary of its components. Each successive chapter looks at an individual operating system component, its important characteristics, the salient features of its design, and its interactions with other components. The discussion of the system proceeds in a “middle-out” fashion: It begins in the middle with processes and objects, moves toward the top to discuss protected subsystems and API environments, and then zigzags its way to the bottom toward memory management, the kernel, the I/O system, and networking.