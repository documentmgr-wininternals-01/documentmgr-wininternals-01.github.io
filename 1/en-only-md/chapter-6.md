# CHAPTER SIX

# THE VIRTUAL MEMORY MANAGER

At one time, computers were single-process, single-thread systems. Programmers, both experienced and aspiring, had to reserve time to work from the computer's one console. The programmer was the operating system, responsible for manually loading a program into memory using switches, paper tape, or keypunched cards. Once a program was loaded, the programmer entered a starting address and directed the processor to jump to it and begin executing. Loading and executing more than one program at a time was not possible. Needless to say, the processor sat idle much of the time.

In operating system technology, advancement has meant finding ways to keep the processor busy more of the time and, thus, get more work done. Multitasking systems load multiple programs into memory and keep the processor busy by switching among them. How the operating system distributes the available memory among processes while protecting the code and data of one process from the other processes is the subject of memory management, and in the case of Windows NT, virtual memory management.

In the early days of computing, it was not possible to execute a program that was bigger than the computer's physical memory. Later, programmers began writing overlays, programs that swap portions of their code to disk and load other parts of the program into memory. When the code on disk was needed, the program would load it back into memory, overlaying code that was not in use. Aside from being tedious to program and difficult to maintain and update, overlays required each application to recreate the code that swapped memory contents to disk.

Virtual memory (VM), first implemented in 1959, $^{1}$ took the onus of memory management off the programmer and placed it on the operating system. VM is a centralized system for swapping memory contents to disk when memory gets full. It allows programmers to create and run programs that require more memory than is present on their computers, and it has become the standard memory management technique for all but the simplest operating systems.

The NT executive's virtual memory component, the VM manager, is the native memory management system for Windows NT. Any memory management capabilities an environment subsystem provides are based on NT's VM manager. The VM manager was designed and implemented by Lou Perazzoli, who also served as the engineering manager and project leader for NT. Together with other team members, Lou established the following goals for the VM manager:

■ Make it as portable as possible.
■ Make it work reliably and efficiently on all sizes of applications without requiring system tuning by a user or an administrator.
Provide modern memory management features, such as mapped files, copy-on-write memory, and support for applications using large, possibly sparse, address spaces.
- Allow processes to allocate and manage private memory.
- Provide mechanisms that support environment subsystems, such as allowing a subsystem (with the proper access rights) to manage the virtual memory of a client process.
Balance the needs of multiprocessing with the speed of memory access. (For example, protecting data structures using multiple levels of locking can increase parallelism in the VM manager, but each lock creates additional overhead.)

The next section begins with an introduction to virtual memory systems. Following that is an examination of NT's version of virtual memory—the VM manager—and additional features and services the VM manager provides to environment subsystems. A description of the VM manager's implementation follows, including coverage of key data structures and algorithms.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. The Atlas computer, developed at Manchester University around 1959, provided virtual memory. However, the concept did not become popular until at least a decade later with the creation of the Multics operating system.</span></small>

## 6.1 Virtual Memory

Memory has several characteristics: a physical structure, a logical structure, and the manner in which the operating system translates (or doesn't translate) from one structure to the other.

Physical memory is organized as a series of 1-byte storage units. Bytes are numbered starting with 0 and extending to the amount of memory available in the system configuration (minus 1), as shown in Figure 6-1. This set of numbers (shown here in hexadecimal form) comprises the physical address space of the machine.$^{2}$

![](images/page_192_image_5.webp)

<details>
<summary>text_image</summary>

Address
003FFFFFh
003FFFFFEh
003FFFFFOh
003FFFFCh
.
.
.
00000011h
00000010h
0000000Fh
0000000Eh
00000000h
0000000Ch
00000008h
0000000Ah
00000009h
00000008h
.
.
.
00000003h
00000002h
00000001h
00000000h
Byte
Contents
= 4 MB
</details>

Figure 6-1. Physical Address Space

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. Word-oriented machines also exist, but this chapter is concerned only with byte-oriented machines.</span></small>

Logical memory, more commonly called virtual memory, is the way in which a program views memory, and in modern operating systems it rarely corresponds to the physical memory structure. Virtual memory systems usually adopt either a segmented view or a linear view of memory. All early personal computers based on Intel chips, from the Intel 8086 through the 80286, use a segmented model. A segmented addressing system divides physical memory into units of (usually) contiguous addresses, called segments. A typical address includes the segment number and an offset within the segment.

In contrast, most RISC processors, and even the recent CISC processors from Intel, support a linear addressing architecture. Linear addressing coincides more closely with the actual physical structure of memory than does segmented addressing. Addresses in a linear scheme begin at 0 and extend, byte by byte, to the uppermost boundary of the address space.

A virtual address space is the set of memory addresses available for a process's threads to use. Every process has a unique virtual address space that is generally much larger than physical memory. Although the number of physical addresses on a particular computer is limited by how much memory the computer has (with each byte claiming a unique address), the number of virtual addresses is limited only by the number of bits in a virtual address. Each bit can be either turned on or turned off; thus, for example, the MIPS R4000 processor, which has 32-bit addresses,$^{3}$ boasts a virtual address space of $2^{32}$, or four billion bytes (4 gigabytes), as illustrated in Figure 6-2.

The discrepancy between a physical address space and a virtual address space necessitates the two tasks of a virtual memory system:

To translate, or map, a subset of each process's virtual addresses into physical memory locations. When a thread reads or writes its virtual address space, the virtual memory system (some of which can be implemented in hardware) uses the virtual address to find the correct physical address before transferring data.
To swap some of the contents of memory to disk when memory becomes overcommitted—that is, when threads in the system try to use more memory than is physically available.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">3. The MIPS R4000 actually provides 64-bit addresses but allows an operating system to use either 32-bit or 64-bit addresses. The first version of Windows NT uses 32-bit addresses for compatibility with the Intel 386.</span></small>

![](images/page_194_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["FFFFFFFFh"] --> B["= 4 GB"]
  C["FFFFFFFEh"] --> B
  D["FFFFFFFF0h"] --> B
  E["FFFFFFFFCh"] --> B
  F["..."] --> G["..."]
  G --> H["..."]
  I["FFFFFFFF4h"] --> J["= 4 MB"]
  K["FFFFFFFF3h"] --> J
  L["FFFFFFFF2h"] --> J
  M["FFFFFFFF1h"] --> J
  N["..."] --> O["..."]
  P["003FFFFFFf"] --> Q["= 4 MB"]
  R["003FFFFFFe"] --> Q
  S["003FFFFFFD"] --> Q
  T["003FFFFFCh"] --> Q
  U["..."] --> V["..."]
  W["00000011h"] --> X["= 4 MB"]
  Y["00000010h"] --> X
  Z["0000000Fh"] --> X
  AA["0000000Eh"] --> X
  AB["0000000Dh"] --> X
  AC["0000000Ch"] --> X
  AD["0000000Bh"] --> X
  AE["0000000Ah"] --> X
  AF["00000009h"] --> X
  AG["00000008h"] --> X
  AH["..."] --> AI["..."]
  AJ["..."] --> AK["..."]
  AL["00000003h"] --> AM["= 4 GB"]
  AN["00000002h"] --> AM
  AO["00000001h"] --> AM
  AP["0000000h"] --> AM
```
</details>

Figure 6-2. Linear Virtual Address Space

The first task, mapping virtual addresses to physical addresses, allows a program to be easily relocated in memory as it is executing. The virtual memory system moves portions of the program to disk and then back to memory, possibly locating them in a different place. It then updates the logical-to-physical memory mappings to point to the new location.

The second task, swapping memory contents to disk, results from the first task. It's clearly impossible for a process to address 4 GB of memory when only 4 MB of physical memory is present on a machine. Virtual memory systems accomplish this feat by using the disk drive as backup “memory” (called a backing store). When physical memory becomes overcommitted, the virtual memory system selects data stored in memory for removal and then transfers it temporarily to a file on disk. When the data is again required by an executing thread, the virtual memory system transfers it back into memory.

Moving data back and forth between memory and disk would be unacceptably slow if the virtual memory manager moved it a byte at a time. Therefore, the virtual address space is divided into blocks of equal size called pages. Likewise, physical memory is divided into blocks called page frames, which are used to hold pages. Each process has a set of pages from its virtual address space that are present in physical memory at any given time. Pages that are in physical memory and immediately available are called valid pages. Pages that are stored on disk (or that are in memory but are not immediately available) are called invalid pages, as illustrated in Figure 6-3.

When an executing thread accesses a virtual address in a page marked “invalid,” the processor issues a system trap called a page fault. The virtual memory system locates the required page on disk and loads it into a free page frame in physical memory. When the number of available page frames runs low, the virtual memory system selects page frames to free and copies their contents to disk. This activity, known as paging, is imperceptible to the programmer.

![](images/page_195_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Virtual Address Space
  A["Invalid"] -->|= 4 GB| B["Page Frame"]
  C["Valid"] -->|Page Frame| D["4 KB"]
  E["..."] --> F["4 KB"]
  G["..."] --> H["..."]
  I["..."] --> J["..."]
  K["..."] --> L["..."]
  M["..."] --> N["..."]
  O["..."] --> P["..."]
  Q["..."] --> R["..."]
  S["..."] --> T["..."]
  U["..."] --> V["..."]
  W["..."] --> X["..."]
  Y["..."] --> Z["..."]
  AA["..."] --> AB["..."]
  AC["..."] --> AD["..."]
  AE["..."] --> AF["..."]
  AG["..."] --> AH["..."]
  AI["..."] --> AJ["..."]
  AK["..."] --> AL["..."]
  AM["..."] --> AN["..."]
  AO["..."] --> AP["..."]
  AQ["..."] --> AR["..."]
  AS["..."] --> AT["..."]
  AU["..."] --> AV["..."]
  AW["..."] --> AX["..."]
  A --> B
  B --> D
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
```
</details>

Figure 6-3. Mapping Virtual Pages to Physical Page Frames

Page faults can be expensive operations, requiring many processor cycles to complete. Large page sizes offset this cost, however, because more data is loaded into memory for each page fault, and therefore, fewer page faults tend to occur. (Of course, too large a page size can result in more data than necessary being loaded, so a balance between large and small page sizes must be achieved.) The number of bytes in a page is generally a power of 2 and is often determined by hardware. Windows NT adopts the page size established by the Intel 386, which is $2^{12}$, or 4 KB. (The MIPS R4000 allows software to determine the page size.)$^{4}$

Although mapping virtual addresses to physical addresses and transferring data to and from the backing store are the primary tasks of a virtual memory system, it must perform several other duties as well:

It must allow two processes to share memory easily and efficiently.
It must protect both shared and private memory from unauthorized access.
If it runs on multiprocessor computers, as does Windows NT, it must respond to page faults from more than one thread at a time.

The way in which the NT executive's virtual memory system, the VM manager, performs these tasks is the subject of the rest of this chapter.

## 6.2 User-Mode Features

The NT VM manager provides rich functionality to user-mode processes through its native services. The environment subsystems use the services to manage their client processes. The Win32 subsystem also exports some of the capabilities provided by the native memory services in the Win32 API.

The VM manager allows user-mode subsystems to share memory efficiently using objects that are protected, named, and manipulated like other executive objects. The subsystems can set page-level protection on private memory, and they can lock selected pages in memory. They can also take advantage of mapped files and manage the virtual address spaces of their clients.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">4. Unless otherwise indicated, when this chapter refers to the Intel 386, you can assume that the information is also true for 386-compatible processors (such as the AMD386 by Advanced Micro Devices) and upwardly compatible Intel processors (such as the Intel 486).</span></small>

The following subsections focus on the capabilities the VM manager makes available to user mode: managing a process's virtual address space, sharing memory between processes, and protecting one process's virtual memory from other processes.

## 6.2.1 Managing Memory

As Chapter 4, “Processes and Threads,” showed in the diagram of attributes and services for process objects (Figure 4-3), the VM manager furnishes a set of native services a process can use to directly manage its virtual memory. These services allow a process to do the following:

- Allocate memory in a two-stage process
- Read and write virtual memory
- Lock virtual pages in physical memory
- Get information about virtual pages
■ Protect virtual pages
- Flush virtual pages to disk

The VM manager establishes a two-phased approach to memory allocation—reserving it and then committing it. Reserved memory is a set of virtual addresses that the VM manager has reserved for a process's future use. Reserving memory (that is, virtual addresses) is a fast and cheap operation in Windows NT. Committed memory is memory for which the VM manager has set aside space in its paging file, the disk file to which it writes virtual pages when removing them from memory. When a thread allocates virtual memory, it can reserve and commit the memory simultaneously, or it can simply reserve the memory, committing it only as necessary.

Reserving memory is useful when a thread is creating dynamic data structures. The thread reserves a sequence of virtual addresses that it commits as necessary to contain data. If the data structure needs to grow, the thread can commit additional memory from the reserved region. This strategy guarantees that no other thread running within the process (a library package, for example) or another process (such as a Win32 subsystem thread) can use the contiguous virtual addresses that the data structure might need for expansion. A thread can select the starting virtual address of a reserved region, or it can allow the VM manager to find a place for it in the process's virtual address space.

The VM manager deducts from a process's paging file quota for committed memory but not for reserved memory. This dual level of semantics allows a thread to reserve a large region of virtual memory but avoid being charged quota for it until the memory is actually needed. It also helps to keep the paging file free for virtual memory pages that are actually being used. When a particular range of addresses is not being used, a thread can “decommit” them, thus freeing space in the paging file and restoring the process’s paging file quota. (See Chapter 4, “Processes and Threads,” for more information regarding process quotas.)

For time-critical applications and those with other performance requirements, the VM manager allows a user-mode subsystem or other process with special privileges to lock selected virtual pages in memory. This ensures that a critical page will not be removed from memory while any thread in the process is running. For example, a database application that uses a tree structure to maintain its data might choose to lock the root of the tree in memory so that accessing the database doesn't result in unnecessary page faults.

Like other NT services, the VM services allow the caller to supply a process handle to indicate a process whose virtual memory is to be manipulated. The caller can manipulate its own virtual memory or that of another process. This capability is powerful because it allows one user-mode process to manage the address space of another. For example, one process can create another process, giving itself the right to manipulate the new process's virtual memory. Thereafter, the first process can allocate and free and read and write memory on behalf of the second process by calling virtual memory services and passing in the second process's handle. This feature is used by subsystems to manage the memory of their client processes.

Win32 applications have access to many of these VM manager capabilities through the Win32 API. They can allocate and free virtual memory, read and write virtual memory, flush virtual pages to disk, get information about a range of virtual pages, lock virtual pages in memory, and protect specified pages. None of these API routines allow a Win32 program to tweak the virtual memory of another process, however, with the exception of the Read-ProcessMemory() routine and the WriteProcessMemory() routine. These are intended for use by user-mode debuggers to establish breakpoints and maintain instance data for a process being debugged.

## 6.2.2 Sharing Memory

An important task of any memory management system is to allow processes to share memory when they require it or when sharing would make the operating system more efficient. For example, if two processes compile C programs, memory usage can be minimized if only one copy of the C compiler is loaded into memory. (Of course, each process must also retain private memory areas in which private code and data are stored.)

Virtual memory provides a convenient mechanism for sharing memory. Because each process has a separate virtual address space, the operating system can load the compiler into memory once, and when another process invokes the compiler, the VM manager can simply map the second process's virtual addresses to the physical page frames already occupied by the compiler, as illustrated in Figure 6-4.

Similarly, if two cooperating processes create a shared memory buffer, the virtual address space of each can be mapped to the same physical page frames occupied by the buffer. In the compiler example, the VM manager allows neither process to modify the pages occupied by the compiler. The virtual pages in both processes are designated read-only. In the case of the buffer, however, threads in both processes might need to write to the shared buffer. Therefore, the pages are designated read/write. Of course, when sharing a data structure in this way, the threads using it must synchronize their access to the shared memory to prevent simultaneous access and corrupted data. (Memory protection is described in Section 6.2.3.)

The Win32 subsystem makes the NT executive's memory-sharing capabilities available to Win32 applications through its file-mapping API routines, a topic described in the next subsection.

## 6.2.2.1 Sections, Views, and Mapped Files

Like all other components of Windows NT, the VM manager is fully parallel. It runs simultaneously on all processors in a multiprocessor computer and must share its data structures among threads running on different processors. Therefore, it was important to create an efficient and secure solution for sharing memory in Windows NT, not only for user-mode programs but also for the system itself.

Shared memory can be defined as memory that is visible from more than one process or that is present in more than one virtual address space. Windows NT's approach to sharing resources is to implement them as protected objects, and memory is no exception. The section object, which the Win32 subsystem makes available as a file-mapping object, represents a block of memory that two or more processes can share. A thread in one process creates a section object and gives it a name so that threads in other processes can open handles to it. After opening a handle to a section object, a thread can map the section or parts of the section into their own (or another process's) virtual address space.

![](images/page_200_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Process 1\nVirtual Memory"] --> B["Physical Memory"]
  C["Process 2\nVirtual Memory"] --> B
  B --> D["Compiler Image"]
```
</details>

Figure 6-4. Sharing Memory

An NT section object can be quite large, spanning tens, hundreds, or even thousands of pages. To conserve its virtual address space, a process need map only the portion of the section object that it requires; the portion it maps is called a view of the section. A view provides a window into the shared memory region, and different processes can map different or even multiple views of a section, as shown in Figure 6-5.

![](images/page_201_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Process1["Process 1\nVirtual Memory"]
    direction TB
  Input1["Input"] --> View1["View"]
  Input2["Input"] --> View2["View"]
  end

  subgraph Process2["Process 2\nVirtual Memory"]
    direction TB
  Input3["Input"] --> View1["View 1"]
  Input4["Input"] --> View2["View 2"]
  end

  subgraph PhysicalMemory["Physical Memory"]
    direction TB
  Input5["Input"] --> Section1["Section"]
  Input6["Input"] --> Section2["Section"]
  Input7["Input"] --> Section3["Section"]
  end

  Process1 ==> PhysicalMemory
  Process2 ==> PhysicalMemory
```
</details>

Figure 6-5. Mapping Views of a Section

Mapping views of a section allows a process to access large blocks of memory that it otherwise might not have enough virtual address space to map. For example, a company might have a large database containing information about its employees. The database program creates a section object to contain the entire employee database. When a user queries the database, the program maps a view of the database section into its virtual address space, gets data from it, unmaps the view, and then maps another view of the section to get more information. In effect, it “windows” through this large section object a region at a time, getting data from every part of the database, without running out of virtual address space.

Like private memory, the contents of shared memory are paged to disk when demand for memory is high. The VM manager writes most pages, both private and shared, to the paging file when it removes them from memory. However, the VM manager also allows section objects to be paged to a mapped file. The corporate employee database is an example of a mapped file. The database program uses the section object to bring the contents of the database file into virtual memory. The program can then access the file as a large array by mapping different views of the section object and reading or writing to memory rather than to the file (an activity called mapped file I/O). When the program accesses an invalid page (one not in physical memory), a page fault occurs, and the VM manager automatically brings the page into memory from the mapped file. If the application modifies the page, the VM manager writes the changes back to the file during its normal paging operations.

The NT executive uses mapped files to load executable images into memory, and the system's cache manager uses mapped files to read and write cached pages. NT's I/O system uses memory-mapped files to carry out I/O requests, allowing the VM manager to page any changes to disk as part of its normal paging operations.

Win32 applications can use mapped files to conveniently perform random I/O (in addition to sequential I/O) to large files. The application creates a Win32 file-mapping object (which corresponds to an NT section object) to contain the file, and then reads or writes to random locations in the file. The VM manager pages in the needed portions of the file automatically and writes any changes back to disk.

## 6.2.2.2 Section Object

Section objects, like other objects, are allocated and deallocated by the object manager. The object manager creates and initializes an object header, which it uses to manage the objects; the VM manager defines the body of the section object. The VM manager also implements services that user-mode threads can call to retrieve and change the attributes stored in the body of section objects. The section object is shown in Figure 6-6.

![](images/page_203_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Type"] --> B["Section"]
  B --> C["Object Body Attributes"]
  C --> D["Maximum size\nPage protection\nPaging file/mapped file\nBased/not based"]
  E["Services"] --> F["Create section\nOpen section\nExtend section\nMap/unmap view\nQuery section"]
```
</details>

Figure 6-6. Section Object

The following table summarizes the unique attributes stored in section objects:

| Attribute | Purpose |
| --- | --- |
| Maximum size | The largest size to which the section can grow in bytes; if mapping a file, it is the size of the file. |
| Page protection | Page-based memory protection assigned to all pages in the section when it is created. |
| Paging file/mapped file | Indicates whether the section is created empty (backed by the paging file) or loaded with a file (backed by the mapped file). |
| Based/not based | Indicates whether a section is a based section, which must appear at the same virtual address for all processes sharing it, or a nonbased section, which can appear at different virtual addresses for different processes. |

Table 6-1. Section Object Attributes

Mapping a view of a section object makes a portion of the section visible in a process's virtual address space. Likewise, unmapping a view of a section removes it from the process's virtual address space.

Sharing occurs when two processes map portions of the same section object into their address spaces. When two processes share memory in this way, they must synchronize their access to it to avoid changing data at the same time. Events, semaphores, or even hardware-dependent locks can be used to synchronize access to a shared section. Section objects themselves are not defined as synchronization objects; that is, a thread cannot synchronize its execution by waiting on a handle to a section object. Win32 applications can use mutexes, events, critical sections, or semaphores to synchronize their access to the file-mapping object—their equivalent of a section object.

To map a view of a section, a process must first acquire a handle to it. The process that creates the section object always has a handle. Other processes (those with appropriate access rights) can open handles to the section object if the section has a name. Alternatively, a process can be given a handle to a section object through process inheritance or when another process duplicates its section handle and passes the duplicate handle to the recipient process. Memory sharing occurs in all of these cases. If a shared section is created as a temporary object, the object manager deletes the shared memory when the last reference to the section object is released. Permanent section objects are not deleted.

## 6.2.3 Protecting Memory

Memory protection in Windows NT is provided in four forms. The first three are common to most modern operating systems:

A separate address space for each process. The hardware disallows any thread from accessing the virtual addresses of another process.
- Two modes of operation: kernel mode, which allows threads access to system code and data; and user mode, which doesn't.
A page-based protection mechanism. Each virtual page has a set of flags associated with it that determines the types of access allowed in user mode and in kernel mode.

And the following mechanism, unique to Windows NT, provides one more form of memory protection:

\- Object-based memory protection. Each time a process opens a handle to a section object or maps a view to it, the Windows NT security reference monitor checks whether the process attempting the operation is allowed access to the object.

The following subsections focus on the two types of memory protection that these mechanisms support—process-private memory protection and shared memory protection.

## 6.2.3.1 Process-Private Memory

Each time a thread uses an address, the NT executive's VM manager, along with hardware, intervenes and translates the virtual address into a physical address. A virtual memory system, by controlling the translation of virtual addresses, can ensure that threads in one process do not access a page frame of memory belonging to another process.

In addition to the implicit protection offered by virtual-to-physical address translation, every processor that supports virtual memory provides some form of hardware-controlled memory protection. The protections they provide and their hardware implementations vary, however. Often, hardware protection is minimal and must be supplemented with mechanisms provided by the virtual memory software. This fact makes the VM manager in Windows NT subject to hardware differences more than other parts of the operating system are.

Hardware-based page protection takes effect each time a thread accesses memory. On the MIPS R4000 processor, for example, each page of a process's virtual memory is designated as either a user-mode page (low 2 GB) or a kernel-mode page (high 2 GB) and either a read-only or a read/write page. If the executing thread is running in kernel mode, the processor allows it to read any valid page of memory and write valid pages with the read/write designation. If the thread is running in user mode, it can read only valid user pages and can write only those valid user pages with the read/write designation. The MIPS R4000 issues a page fault if the accessed page is invalid (not in memory). It issues an address-error exception (access violation) if a thread attempts to read or write a valid page in violation of the rules.

The hardware can perform its protection checks only on valid pages—those that are present in memory. If a thread accesses an invalid page (one that is not in memory), the MIPS R4000 issues a page fault, and the VM manager's paging software takes over the page protection task.

The VM manager provides the same page protections that the MIPS R4000 supplies for valid pages:

Read-only
Read/write

The VM manager supplements these basic protections with a few of its own:

■ Execute-only (if the hardware supports it)
■ Guard-page
■ No-access
■ Copy-on-write

Using native virtual memory services, an environment subsystem can control the page-level protection on private virtual pages. Controlling page-level protection can lead to more reliable programs by ensuring that threads do not write to pages that should be read-only. This capability is also useful, for example, in debugging a multithreaded program in which one thread is erroneously writing to memory. By temporarily changing the protection of that page to read-only or no-access, the debugger can catch the thread in action and find the error.

A thread can neither read from nor write to a page with execute-only access, but it can jump to an address within the page and begin executing. This type of protection is appropriate for shared application software, such as an editor or a compiler. All threads should be able to run the software, but none should be allowed to read from or write to the executable image. (Note that neither the MIPS R4000 nor the Intel 386 or 486 support execute-only protection. Therefore, on these processors, execute access is equivalent to read-only access.)

The VM manager provides guard-page protection to facilitate automatic bounds checking on stacks, but this type of page protection can be used to demarcate other data structures as well. When a thread accesses a guard page, the VM manager generates a guard-page exception and the caller receives a message that the guard page was touched. The VM manager then allows the operation to continue. If a subsystem or other native application places a guard page at the end of a dynamic array, for example, the subsystem will receive a warning from the VM manager when it accesses the guard page, and it can extend the array dynamically.

No-access page protection is used to prevent any thread from reading from or writing to a particular page. The VM manager issues an exception if an address in the page is accessed. Virtual pages that have not been allocated at all or those that have been reserved but not committed are assigned the no-access page protection by the VM manager. No-access page protection is used primarily by debuggers.

The Win32 subsystem makes the VM manager's page protection visible to Win32 applications through its VirtualProtect() routine. This routine allows applications to designate individual virtual pages as read-only, read/write, or no-access. Guard-page, execute-only, and copy-on-write protection are not provided.

## 6.2.3.2 Shared Memory

The copy-on-write page protection, mentioned in the previous subsection, is an optimization the VM manager uses to save memory. When two processes want to read and write the same memory contents (but not share them), the VM manager assigns the copy-on-write page protection to the memory region. It then shares the physical memory between the processes as long as neither of them writes to it. If a thread in one of the processes writes to a page, the VM manager copies the physical page frame to another location in memory, updates the process's virtual address space to point to the copy, and sets the new page's protection to read/write. As shown in Figure 6-7, the copied page is not visible to threads in other processes. Hence, the thread can write to its copy of the page without affecting other processes that are using the page.

![](images/page_207_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Process1["Process 1\nVirtual Memory"]
  A1["Page 1"] --> B1["(copy-on-write)"]
  A2["Page 2"] --> B2["(copy-on-write)"]
  B1 --> C1["Physical Memory"]
  B2 --> C2["(read/write)"]
  end

  subgraph Process2["Process 2\nVirtual Memory"]
  A3["Page 1"] --> B3["(copy-on-write)"]
  A4["Page 2"] --> C3["(read/write)"]
  end

  C1 --> D1["Section"]
  C2 --> D2["Page 2 Copy"]
```
</details>

Figure 6-7. Copy-on-Write Protection

Copy-on-write protection is useful for pages containing code; it ensures that only the process whose thread modifies the image is affected by the change. For example, code pages start out as execute-only pages. However, if a programmer sets a breakpoint while debugging a program, the debugger must add a breakpoint instruction to the code. To do so, it first changes the protection on the page to copy-on-write. The VM manager immediately creates a private copy of the code page for the process whose thread set the breakpoint. Other processes continue using the unmodified code. The Win32 subsystem does not make copy-on-write page protection directly available to Win32 applications, but it indirectly uses copy-on-write protection to implement per-process instance data in its dynamic-link libraries (DLLs) and elsewhere.

Copy-on-write page protection is one example of an optimization technique called lazy evaluation that the VM manager uses whenever possible. Lazy-evaluation algorithms avoid performing an expensive operation until it is absolutely required. If the operation is never required, then no time is wasted on it. The POSIX subsystem is one component that takes great advantage of this optimization. Typically, when a process calls the fork() API routine to create another process on a POSIX system, the operating system copies the address space of the first process to the second—a time-consuming operation. The new application frequently calls the exec() API routine immediately, which reinitializes the address space with an executable program, rendering the first copy operation superfluous. The VM manager's lazy-evaluation algorithm, in contrast, simply marks the parent's pages with the copy-on-write page protection designation and shares the parent's pages with the child. If the child (or parent) process never writes to its address space, the two processes continue sharing and no copying is done. If one of them does write, the VM manager copies only the pages the process has written to, rather than copying the entire address space.

All the memory protection mechanisms described so far are implemented in either hardware or low-level memory management software that is invoked each time a thread uses an address. The Windows NT object architecture provides an additional layer of protection for memory shared between two processes. The security subsystem protects section objects in the same way it protects other executive objects—by using access control lists (ACLs). (See Chapter 3, “The Object Manager and Object Security.”) A thread can create a section object whose ACL specifies which users or groups of users can read, write, get information about, or extend the size of the section.

The security reference monitor checks the protection on a section object whenever a thread tries to open a handle to a section or to map a view of it. If the ACL doesn't allow the operation, the object manager rejects the call. Once a thread has successfully opened a handle to a section, its actions are still subject to the page-based protections previously described.

A thread can change the page-level protection on virtual pages in a section if the change doesn't violate the ACL on the section object. For example, the VM manager allows a thread to change the pages of a read-only section to have copy-on-write access but not to have read/write access. The change to copy-on-write access is allowed because it has no effect on other processes sharing the data.

Security also comes into play when a thread creates a section to contain a mapped file. To do so, the thread must have access to the underlying file object. For example, a thread that creates a section object to map a file must have at least read access to the file, or the operation will fail. Once a file is loaded into a section, the thread can change the ACL on the section object, but only within the bounds set by the ACL on the file that was mapped.

## 6.3 Virtual Memory Implementation

Thus far, this chapter has focused on general virtual memory principles and the user-mode features provided in the NT executive's VM manager. The following subsections delve into internal matters—data structures and algorithms that are not visible to user-mode code but that affect the operation and performance of virtual memory. The layout of a process's virtual address space is described first, followed by an explanation of paging mechanisms and policies governing a process's use of memory. A brief description of the two primary data structures in the virtual memory component follow. Finally, the higher-level issues of multiprocessing and portability of the virtual memory system are addressed.

## 6.3.1 Address Space

Each native NT process has a large virtual address space of 4 GB, 2 GB of which are reserved for system use.$^{5}$ The lower half of the virtual address space is accessible to user-mode and kernel-mode threads and is unique for each process. The upper half of the virtual address space is accessible only to kernel-mode threads and is the same for every process. A process's virtual address space is illustrated in Figure 6-8.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">5. The MTPS R4000 dictates that 2 GB of address space be reserved for system use. Other processors require less, but to ensure the system's portability, 2 GB are always reserved.</span></small>

![](images/page_210_image_2.webp)

<details>
<summary>text_image</summary>

FFFFFFFh
Nonpaged
C0000000h
Paged
Directly Mapped Addresses
System Memory
(2 GB)
80000000h
Paged
User Memory
(2 GB)
00000000h
</details>

Figure 6-8. Virtual Address Space

Kernel code and data reside in the lower portion of system memory (from 80000000 through BFFFFFFh on the MIPS R4000), and they are never paged out of memory. On the MIPS R4000, this region of memory is directly mapped by the hardware. That is, the processor zeroes out the three most significant bits of any virtual address in this range and uses the remaining bits as a physical address (which has the effect of placing the data in low physical memory). Because the addresses in this range are translated by the hardware and are never invalid, data access from this region of memory is extremely fast. It is used for portions of the kernel that rely on maximum performance, such as the code that dispatches threads for execution on a processor.

The upper portion of system memory is controlled by the VM manager and is used to store other system code and data. A part of this area is reserved for code and data that can be paged to disk, and another part is reserved for system code that can never be paged out of memory (the code that does the paging, for example).

When you create a new process, you can specify that the VM manager initialize its virtual address space by duplicating the virtual address space of another process or by mapping a file into its virtual address space. For instance, the POSIX subsystem uses the former tactic when one of its clients creates a child process. The child process's address space is a replica of its POSIX parent process. (Actually, the parent and child share copy-on-write pages, so no copying takes place immediately.) The latter tactic is used when a new process is created to run an executable program. For example, when a user runs the chkdk utility, the NT process manager creates a process and the VM manager initializes its address space with the chkdk image, which is then executed.

Environment subsystems can present to their client processes views of memory that do not correspond to the virtual address space of a native NT process. Win32 applications use an address space that is identical to the native address space, but the 16-bit OS/2 subsystem and the virtual DOS machines (VDM) subsystem present altered views of memory to their clients.

## 6.3.2 Paging

The design of an operating system component often reveals itself when you ask two important questions:

What mechanisms does the component use to do its work?
What policies govern the mechanisms?

Virtual memory mechanisms include the way in which the VM manager translates virtual addresses into physical addresses and the way in which it brings pages into physical memory. Virtual memory policies, in contrast, determine when to bring a page into memory and where to place it, for example.

Often the processor provides primitive paging mechanisms, which the virtual memory system augments. The pager, the VM manager's code that transfers pages to and from disk, is an important intermediary between hardware mechanisms and software policies:

It makes an invalid page valid when a page fault occurs (for example, by loading a page into memory from disk).
- It provides page-based protection for invalid pages and enhances the protections that the hardware provides for valid pages.
It updates and maintains memory management data structures.

In addition, the pager enforces the paging policies set by the VM manager. The next subsection describes the virtual memory mechanisms supplied by the MIPS R4000. The subsection that follows it summarizes the paging policies of the VM manager.

## 6.3.2.1 Paging Mechanisms

Every processor that supports virtual memory does so differently. Therefore, code that directly interfaces with virtual memory hardware is not portable and must be modified for each new hardware platform. In the best of circumstances, as in Windows NT, such code is small and well isolated.

The information in this section is specific to the MIPS R4000 and provides one example of how the VM manager interoperates with a processor. Much of this information is also applicable to the Intel CISC processors, but for simplicity, the Intel processors are not discussed at length here.

The MIPS R4000 contains two modules: the 32-bit RISC processing unit (called CPI) and a separate on-chip module (called CP0) that handles address translation and exception handling. CP0 automatically captures each address that a program generates and translates it into a physical address. If the page containing the address is valid (present in memory), CP0 locates it and retrieves the information. If the page is invalid (not present in memory), CP0 generates a page fault, and the VM manager's pager is invoked.

To ensure fast memory access, the MIPS R4000 (as well as the Intel processors) provides an array of associative memory called the translation lookaside buffer (TLB). Associative memory, such as the TLB, is a vector whose cells can be read simultaneously and compared to a target value. In the case of the TLB, the vector contains the virtual-to-physical page mappings of the most recently used pages and the type of page protection applied to each page. Figure 6-9 is a simplified depiction of the TLB.

![](images/page_212_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Virtual Address"] --> B["Match"]
  B --> C["Virtual page number: 17"]
  C --> D["Virtual page 5"]
  C --> E["Virtual page 64"]
  C --> F["Virtual page 17"]
  F --> G["Virtual page 7"]
  F --> H["Virtual page 6"]
  F --> I["Virtual page 65"]
  D --> J["Page frame 290"]
  E --> K["Invalid"]
  F --> L["Page frame 1004"]
  G --> M["Invalid"]
  H --> N["Page frame 14"]
  I --> O["Page frame 801"]
```
</details>

Figure 6-9. Accessing the Translation Lookaside Buffer

Virtual addresses that are used frequently are likely to have entries in the TLB, which provides extremely fast virtual-to-physical address translation and, therefore, memory access. If a virtual address is not present in the TLB, it might still be in memory, but virtual memory software, rather than hardware, must find it, in which case access time is slightly slower. If a virtual page has been paged out of memory, the virtual memory system makes its TLB entry invalid. If a process accesses it again, a page fault occurs, and the VM manager brings the page back into memory and re-creates an entry for it in the TLB.

The kernel and the VM manager use software-created page tables to find pages that are not present in the TLB. Page tables are found on most virtual memory systems; sometimes they are implemented by the hardware and sometimes by the software. Conceptually, a page table resembles the data structure shown in Figure 6-10.

A page table entry (PTE) contains all the information necessary for the virtual memory system to locate a page when a thread uses an address. In a simple virtual memory system, an invalid entry in a page table means that the page is not in physical memory and must be loaded from disk. A page fault exception occurs, and the paging software loads the requested page into memory and updates the page table. The processor reissues the instruction that generated the page fault. This time, however, the page table entry is valid and the data is successfully retrieved from memory.

![](images/page_213_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Virtual Address"] --> B["Page Table"]
  C["Virtual Page Number: 5"] --> B
  D["Page offset"] --> B
  B --> E["Page frame 3"]
  B --> F["Page frame 10"]
  B --> G["Invalid"]
  B --> H["Invalid"]
  B --> I["Page frame 7"]
  B --> J["Page frame 5"]
  B --> K["Invalid: transition"]
  B --> L["..."]
  B --> M["..."]
  B --> N["Invalid"]
  B --> O["Page Table Entries"]
```
</details>

Figure 6-10. Conceptual Page Table

The MIPS R4000 has 32-bit addresses, or $2^{32}$ possible virtual addresses for each process. It organizes these virtual addresses into pages $2^{12}$ bytes (4 KB) long, which yields $2^{20}$, or 1,048,576, pages per address space. If page table entries are 4 bytes wide, it takes 1024 page frames of storage ($2^{20}$ times $2^{2}$ divided by $2^{12}$) to map all of virtual memory. And that takes care of only one address space! Each process has a separate address space. To avoid consuming all the memory just for page tables, the VM manager pages the tables in and out of memory as they are needed.

The MIPS R4000 processor allows the operating system to structure page tables in whatever format is most convenient. In contrast, the Intel 386 processor establishes a page table format in hardware. To provide maximum portability from MIPS to Intel processors, the VM manager adopts a two-level page table structure that mimics the Intel format. The first-level table, called a page directory, points to pages in a second-level page table. The second-level page table points to actual page frames, as shown in Figure 6-11 on the next page.

When locating a page table entry, the VM manager (and the NT kernel) translates a MIPS-style virtual address into an Intel-style address using different portions of it as offsets into the page table structure. In addition, one entry in the TLB always contains the virtual base address of the page directory for the currently executing process. (This is the reason that one user process cannot “see” the address space of another. They have different page directories, which point to different page tables.)

Entries in a process's page directory and page tables can be either valid or invalid. If an entry in the page directory is invalid, a page fault occurs to load the directory page and locate a page table page. After the page table page has been made valid, the appropriate entry in the page table is checked. If the page table entry is also invalid, another page fault occurs to locate the code or data page.

The page table entries in these NT-defined page tables are an improvement over the conceptual page table shown earlier. Each page table entry (and each page directory entry) has a transition flag. If the page table entry is marked invalid and the transition flag is set, the page is slated to be reused, but its contents are still valid. Making a transitional page valid is a very fast operation because the VM manager doesn't need to read the page into memory from disk. The page table entries also contain flags that record the page-level protections that the VM manager applies to each page.

![](images/page_215_image_1.webp)

<details>
<summary>flowchart</summary>

This diagram illustrates the architecture of a Virtual Address, showing how Page Directory addresses and Page Table Page address are processed through various offsets to create a final Page Directory Address.
</details>

Figure 6-11. Page Table Structure on the Intel 386 and the MIPS R4000 $^{6}$

When a page frame is shared between two processes, the VM manager inserts a level of indirection into its page tables, as Figure 6-12 illustrates. The data structure it inserts is called a prototype page table entry (prototype PTE).

The prototype PTE, a 32-bit structure that looks similar to a normal page table entry, allows the VM manager to manage shared pages without needing to update the page tables of each process sharing the page. For example, a shared code or data page might be paged out to disk at some point. When the VM manager retrieves the page from disk (pages it in), it needs only to update the pointer stored in the prototype PTE to point to the page's new physical location. Each sharing process's page table remains the same. Prototype PTEs are allocated from paged system space, so, like page table entries, they can be paged if necessary.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">6. This figure is based on Figure 5-9 in the Intel 80386 Processor Reference Manual (Intel Corporation, 1988), 5–8.</span></small>

![](images/page_216_image_1.webp)

<details>
<summary>flowchart</summary>

This diagram illustrates the architecture of a Virtual Address (VDA) and its interaction with Page Directory, Page Table, and Page Frame components.
</details>

Figure 6-12. Address Translation for Shared Memory

## 6.3.2.2 Paging Policies and Working Sets

Virtual memory systems generally define three policies that dictate how (or when) paging is performed: a fetch policy, a placement policy, and a replacement policy.

A fetch policy determines when the pager brings a page from disk into memory. One type of fetch policy attempts to load the pages a process will need before it asks for them. Other fetch policies, called demand paging policies, load a page into physical memory only when a page fault occurs. In a demand paging system, a process incurs many page faults when its threads first begin executing, as they reference the initial set of pages they need to get going. Once this set of pages is loaded into memory, the paging activity of the process decreases.

NT's VM manager uses a demand paging algorithm with “clustering” to load pages into memory. When a thread gets a page fault, the VM manager loads into memory the faulted page plus a small number of pages surrounding it. This strategy attempts to minimize the number of page faults a thread will incur. Because programs, especially large ones, tend to execute in small regions of their address space at any given time, loading clusters of virtual pages reduces the number of page faults.

When a thread receives a page fault, the memory management system must also determine where in physical memory to put the virtual page. The set of rules it uses is called a placement policy. Placement policies, although frequently complicated for segmented memory architectures, are usually simple for linear architectures, which require only that a free page frame be found. In NT, if memory is not full, the VM manager simply selects the first page frame on a list of free page frames. If the list is empty, it traverses a series of other page frame lists that it maintains; the order of traversal depends upon the type of page fault that occurred. (More information about page frame lists appears in Section 6.3.3.)

If physical memory is full when a page fault occurs, a replacement policy is used to determine which virtual page must be removed from memory to make room for the new page. Common replacement policies include least recently used (LRU) and first in, first out (FIFO). The LRU algorithm requires the virtual memory system to track when a page in memory is used. When a new page frame is required, the page that has not been used for the greatest amount of time is paged to disk, and its frame is freed to satisfy the page fault. The FIFO algorithm is somewhat simpler; it removes the page that has been in physical memory for the greatest amount of time, regardless of how often it has been used.

Replacement policies can be further characterized as either global or local. A local replacement policy allocates a fixed (or, as in NT, a dynamically adjustable) number of page frames to each process. When a process uses all of its allotment, the virtual memory software frees (that is, removes from physical memory) one of its pages for every new page fault it incurs. A global replacement policy allows a page fault to be satisfied by any page frame, whether or not that frame is owned by another process. For example, a global replacement policy using the FIFO algorithm would locate the page that has been in memory the longest and would free it to satisfy a page fault; a local replacement policy would limit its search for the oldest page to the set of pages already owned by the process that incurred the page fault.

Global replacement policies have a number of problems. First, they make processes vulnerable to the behavior of other processes. For example, if one or more processes in the system are using large amounts of memory, an executing application is more likely to incur heavy paging. Execution time will increase. Second, an ill-behaved application can undermine the entire operating system by inducing excessive paging activity in all processes. In Windows NT, it is important that the environment subsystems not compete with other processes for their fair share of memory. They must keep a certain number of pages in memory in order to execute efficiently and support their client applications adequately. For these reasons, the VM manager uses a local FIFO replacement policy. This approach requires the VM manager to keep track of the pages currently in memory for each process. This set of pages is called the process's working set. $^{7}$

When created, each process is assigned a minimum working-set size, which is the number of pages the process is guaranteed to have in memory while it is running. If memory is not overly full, the VM manager allows the process to have as many pages as its working-set maximum.$^{8}$ If the process requires more pages, the VM manager removes one of the process's pages for each new page fault the process generates.

To determine which page to remove from a process's working set, the VM manager employs a simple FIFO algorithm, removing pages that have been in memory the longest. (Because replaced working-set pages actually remain in physical memory for a period of time after the replacement, they can be brought back into the working set quickly without requiring a disk read operation. See Section 6.3.3.)

When physical memory runs low, the VM manager uses a technique called automatic working-set trimming to increase the amount of free memory available in the system. It examines each process in memory, comparing the current size of its working set to its minimum working-set value. When it finds processes using more than their minimums, it removes pages from their working sets, making the pages available for other uses. If the amount of free memory is still too low, the VM manager continues removing pages from processes' working sets until each process reaches its working-set minimum.

Once a process drops to its working-set minimum, the VM manager tracks the number of page faults the process incurs. If the process generates page faults and memory is not overly full, the VM manager increases the size of the process's working set. If, however, the process incurs no page faults for a period of time, either the code the process's threads are executing fits comfortably within the process's minimum working set or none of the process's threads are executing. For example, the Windows NT logon process simply waits for a user to log on. Once the user is logged on, the process waits for the user to log off. For the logon process, and for other processes that remain idle much of the time, the VM manager continues lowering the process's working set until the process incurs a page fault. The page fault indicates either that the process's threads have awakened or that the process has reached the lower limit of memory its threads need in order to execute.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">7. P. J. Denning, who published his seminal paper on virtual memory in 1970, used the term working set to refer to the minimum number of pages a process must have in physical memory before its execution can progress. A process with less than its working set is susceptible to thrashing (continuous page faulting). Our definition, “the set of pages in memory at any given time for a process,” is slightly different from Denning’s definition, and the two should not be confused.</span></small>

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">8. The VM manager can also allow a process to exceed its maximum if ample memory is available.</span></small>

A process can change its working-set minimum and maximum by calling a process object service, but the security system's local policy database sets an absolute minimum and maximum for each user-mode process. Although this capability is provided, it is largely unnecessary for individual processes to modify their working-set values. The memory manager is designed, through its use of the local replacement policy and automatic working-set trimming, to track the load on memory and to adjust memory usage accordingly. It attempts to provide the best possible performance for each process without requiring system tuning by individual users or an administrator.

## 6.3.3 Page Frame Database

A process's page tables track where in physical memory a virtual page is stored. The VM manager also needs a data structure to track the state of physical memory. For example, it needs to record whether a page frame is free, and if not, who is using it. The page frame database fills this need. It is an array of entries numbered from 0 through the number of page frames of memory in the system (minus 1). Each entry contains information about the corresponding page frame. The page frame database and its relationship to page tables is depicted in Figure 6-13. As this figure shows, valid page table entries point to entries in the page frame database, and the page frame database entries point back to the page table that is using them. The VM manager uses the forward pointer when a process accesses a valid virtual address. It follows the pointer to locate the physical page corresponding to a virtual address.

Some invalid page table entries also refer to entries in the page frame database. These “transitional” page table entries refer to page frames that are eligible for reuse but have not yet been reused and, therefore, are still intact in memory. If the process accesses one of these pages before it is reused by another process, the VM manager can recover the contents quickly.

![](images/page_220_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Process_1 ["Process 1 Page Table"]
  A["Valid"] --> B{"Decision Point"}
    C["Invalid: disk address"] -.-> B
    D["Invalid: transition"] -.-> B
    E["..."] -.-> B
  end

  subgraph Process_2 ["Process 2 Page Table"]
  F["Valid"] --> G{"Decision Point"}
  H["Invalid: disk address"] --> I["Prototype PTE"]
  J["Valid"] --> I
  K["..."] --> I
  end

  subgraph Process_3 ["Process 3 Page Table"]
  L["Valid"] --> M{"Decision Point"}
    N["Invalid: transition"] -.-> M
    O["Invalid: disk address"] -.-> M
    P["..."] -.-> M
  end

  subgraph Database ["Page Frame Database"]
  Q["In use"] --> R["Standby list"]
  S["Modified list"] --> T["In use"]
  U["..."] --> V["..."]
  W["..."] --> X["..."]
  Y["..."] --> Z["..."]
  AA["..."] --> AB["..."]
  AC["..."] --> AD["..."]
  AE["..."] --> AF["..."]
  AG["..."] --> AH["..."]
  AI["..."] --> AJ["..."]
  AK["..."] --> AL["..."]
  AM["..."] --> AN["..."]
  AO["..."] --> AP["..."]
  AQ["..."] --> AR["..."]
  AS["..."] --> AT["..."]
  AU["..."] --> AV["..."]
  AW["..."] --> AX["..."]
  AY["..."] --> AZ["..."]
  BA["..."] --> BB["..."]
  BC["..."] --> BD["..."]
  BE["..."] --> BF["..."]
  BG["..."] --> BH["..."]
  BI["..."] --> BJ["..."]
  BK["..."] --> BL["..."]
  BM["..."] --> BN["..."]
  BO["..."] --> BP["..."]
  BR["..."] --> BS["..."]
  BT["..."] --> BU["..."]
  BV["..."] --> BW["..."]
  BX["..."] --> BY["..."]
  BBX["..."] --> BYB["..."]
  BYX["..."] --> BYD["..."]
  BYW["..."] --> BYX["..."]
  BYZ["..."] --> BYXB["..."]
  BYXB["..."] --> BYXB["..."]
  BYXB["..."] --> BYXB
  BYXBX["..."] --> BYXB
  BYXBXB["..."] --> BYXB
  BYXBXBX["..."] --> BYXB
  BYXBXBXB["..."] --> BYXB
  BYXBXBXBX["..."] --> BYXB
    BYXBXBXBX<fcel>A<fcel>B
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
  AX --> AZ
  AZ --> BA
  BA --> BA2["BA'"]
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA3["BA%"]
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA2
  BA --> BA' |
  BA2 --> BBX["Modified list"]
    BBX -.-> BBX
```
</details>

Forward pointer →
Backward pointer ←……

Figure 6-13. Page Tables and the Page Frame Database

Other invalid page table entries contain the disk address where the page is stored. When a process accesses one of these pages, a page fault occurs and the VM manager reads the page from the disk.

Page frames can be in one of six states at any given time:

- Valid. The page frame is in use by a process, and a valid page table entry points to it.
Zeroed. The page frame is free and has been initialized with zeros.
■ Free. The page frame is free but is not initialized.
- Standby. A process was using the page frame, but the page frame was removed from the process's working set. The page table entry for it is invalid but marked with a transition flag.
- Modified. This state is the same as the standby state except that the process that used the page also wrote to it, and the contents have not yet been written to disk. The page table entry for it is invalid but marked with a transition flag.
- Bad. The page frame has generated parity or other hardware errors and cannot be used.

Of the page frames that are not in use, the page frame database links together all those that are in the same state, thus creating five separate lists: the zeroed list, the free list, the standby list, the modified list, and the bad page list. The relationship between the page frame database and the page lists is shown in Figure 6-14.

As shown in the figure, these lists account for every page frame in the computer that is not in use. Those that are in use by a process are pointed to by that process's page table. When a process finishes with a page frame or when the VM manager pages its contents to disk, the page frame becomes free and the VM manager places it back in one of its page frame lists.

When the VM manager needs an initialized page frame (one containing all zeros) to service a page fault, it attempts to get the first one in the zeroed page list; if the list is empty, it gets one from the free list and zeroes it.$^{9}$ When the VM manager doesn't require a zeroed page, it uses the first one in the free list; if the free list is empty, it uses one from the zeroed list. In either of these cases, the VM manager uses the standby list if both of the other lists are empty. Whenever the number of pages in the zeroed, free, and standby lists shrinks below a minimum threshold, a thread called the modified page writer “wakes up,” writes the contents of the modified pages to disk, and then moves them to the standby list for reuse.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">9. The U.S. Department of Defense specifies that, for C2-level security, user-mode processes must be given initialized page frames to prevent them from reading a previous process's memory contents. Therefore, the VM manager gives user-mode processes zeroed page frames unless the process is loading data from a disk file, such as an executable image. In the latter case, the VM manager uses nonzeroed page frames, initializing them with the disk image.</span></small>

![](images/page_222_image_1.webp)

<details>
<summary>flowchart</summary>

This diagram illustrates the structure of a Page Frame Database, showing how various states (Zeroed, Free, Standby, Bad, Modified) are mapped to specific 'In use' states.
</details>

Figure 6-14. Page Lists in the Page Frame Database

If even the modified page list becomes too short, the VM manager begins trimming each process's working set to its minimum working-set size. The newly freed pages are placed on the modified or standby list to be reused on demand. A state diagram of page frame transitions is shown in Figure 6-15 on the next page.

Before the VM manager can use a page frame from the standby or modified list, it must first backtrack and update the invalid page table entry (or prototype PTE) that still points to the page frame. Referring back to Figure 6-13, you can see that entries in the page frame database contain pointers back to the previous user's page table (or to a prototype PTE for shared pages), which allows this updating to occur.

![](images/page_223_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  Start["Start"] --> Zeroed["Zeroed"]
  Zeroed --> Free["Free"]
  Free -->|Zero page writer| Zeroed
  Free -->|Restore a disk address in the PTE| Free
  Free -->|Virtual addresses freed or unmapped, or address space deleted| Free
  Free -->|Remove a modified page from a process's working set| Standby["Standby"]
  Standby -->|Modify page writer| Standby
  Standby -->|Remove a page from a process's working set| Standby
  Standby -->|Make a PTE valid, pointing to this page frame| InUse["In Use"]
  InUse -->|Remove a modified page from a process's working set| InUse
  InUse -->|Remove a modified page from a process's working set| Modified["Modified"]
  Modified --> InUse
  InUse -->|Remove a modified page from a process's working set| Standby
```
</details>

Figure 6-15. State Diagram for Page Frames

## 6.3.4 Virtual Address Descriptors

An earlier section of this chapter described the paging policies the VM manager uses to determine when to bring a page into memory, where to put it, and which pages to remove when memory gets full.

The VM manager uses a demand-paging algorithm to know when to load pages into memory. It waits until some thread uses an address and incurs a page fault before it gets a page from disk. Demand paging such as this is a form of lazy evaluation. Lazy-evaluation algorithms avoid performing an expensive operation, such as paging, until it is absolutely required.

The VM manager uses lazy evaluation in another area, that of constructing page tables. For example, when a thread allocates a large region of virtual memory, the VM manager could immediately construct the page tables required to access the entire range of allocated memory. However, if the application doesn't use all the allocated memory, constructing the page tables is a wasted effort. Therefore, the VM manager waits to do so until a thread incurs a page fault. Using lazy evaluation in this way yields a significant performance gain for applications that reserve a lot of memory but use (commit) it sparsely.

Allocating memory, even large blocks of it, is extremely fast with the lazy-evaluation algorithm. The performance gain is not without its trade-offs, however. When a thread allocates memory, the VM manager must respond with a range of virtual addresses for the thread to use. However, because the VM manager doesn't load the process's page table until the thread actually accesses the memory, it can't look at the page table to determine which virtual addresses are free. Therefore, the VM manager must maintain another set of data structures to keep track of the virtual addresses that have already been allocated in the process's address space and those that have not. Virtual address descriptors fill this need.

For each process, the VM manager maintains a set of virtual address descriptors that describes the status of the process's virtual address space. See Figure 6-16.

When a process allocates memory (or maps a view of shared memory), the VM manager creates a virtual address descriptor in which to store any information supplied in the allocation request, such as the range of addresses being allocated, whether the range will be shared or private memory, whether a child process can inherit the contents of the range, and the page protection applied to pages in the range. It then inserts the virtual address descriptor into a process-specific splay tree (a self-balancing binary tree) to speed the process of locating it.

![](images/page_224_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Range: 20000000-2000FFFF\nProtection: read/write\nInheritance: yes"] --> B["Range: 00002000-0000FFFF\nProtection: read-only\nInheritance: no"]
  A --> C["Range: 4E000000-4F000000\nProtection: copy-on-write\nInheritance: yes"]
  C --> D["Range: 32000000-3300FFFF\nProtection: read-only\nInheritance: no"]
  C --> E["Range: 7AAA0000-7AAA00FF\nProtection: read/write\nInheritance: no"]
```
</details>

Figure 6-16. Virtual Address Descriptors

When a thread first accesses an address, the VM manager must create a page table entry for the page that contains the address. To do so, the VM manager finds the virtual address descriptor whose address range also contains the accessed address and uses the information it finds to fill in the page table entry. If the address falls outside the range covered by the virtual address descriptor, the VM manager knows that the thread did not allocate this memory address before using it; an access violation has occurred.

## 6.3.5 Multiprocessing Considerations

Any code that can be run on more than one processor at the same time is subject to some coding constraints. The code must be reentrant, it must allow only one thread to access shared data structures at one time, and it must not permit two threads to acquire resources in such a way that they block each other's execution (a condition known as deadlock). In addition, performance considerations arise in multiprocessor systems that do not occur in single-processor systems.

The VM manager is reentrant, so preventing data corruption and deadlock and achieving good performance were the most important concerns for its multiprocessor execution.

The VM manager uses a spin lock to protect its most important data structure—the page frame database. Whenever a page fault occurs, the pager takes control of the faulting thread to resolve the page fault and update the database. Before accessing the database, the thread must gain ownership of the database spin lock. While the thread owns this spin lock, no other thread can read from or write to the page frame database. Therefore, when two page faults occur simultaneously on Windows NT, one thread might be held up momentarily until the page frame database is free.

Delaying a thread's access to the page frame database is an example of the trade-off between speed and the needs of multiprocessing systems. The VM manager could have allowed separate threads to access different parts of the database simultaneously by carving the database into several data structures and guarding each piece with a separate lock. However, acquiring and releasing locks is an expensive operation, so page faults would take longer if a thread had to acquire three locks instead of one to access the database. In balancing this trade-off, Lou Perazzoli, the VM manager's designer, gave preference to fast page faults over increased parallelism in the pager. He chose to use a single lock to protect the database, assuming that with the lower overhead, a thread would enter and exit the database more quickly, thus freeing it for other threads.

Using a single database lock means that the page frame database can become a performance bottleneck when paging activity is high. To avoid this problem, the VM manager attempts to minimize page faulting in Windows NT. It does the following to keep the number of page faults low:

It gives each process enough pages in its working set to prevent excessive faulting.
It automatically trims processes' working sets to make their unused or excess pages available for other processes.

## 6.3.6 Portability Considerations

The VM manager depends on certain hardware features. The following are processor requirements for the VM manager:

32-bit addresses. (64-bit addresses are supported, but they require some redesign in the VM manager.)
■ Virtual memory and paging support. The processor must provide the ability to map virtual addresses to physical addresses, and it must supply paging mechanisms.
- Transparent, coherent hardware caches for multiprocessor systems. When a thread on one processor updates data in its cache, all other processors must be notified that the data in their caches is no longer correct.
- Virtual address aliasing. The processor must allow two page table entries in the same process to map to the same page frame. The operating system often shares a page with a user process by mapping a second page table entry.

Certain parts of the VM manager are dependent on the features of the processor on which the operating system runs. The parts of the memory manager listed at the top of the next page must be modified for each hardware platform to which it is ported.

Page table entries. When a page table entry is valid, the processor divides the 32 bits into fields and sets them accordingly. When a page table entry is invalid, the VM manager uses the remaining 31 bits as it chooses. The format it selects is based on the virtual memory facilities the processor provides.
Page size. Different processors use different page sizes. The VM manager allocates virtual memory on 64-KB boundaries, which ensures that it can support any page size from 4 KB to 64 KB. Page sizes smaller than 4 KB are not supported.
Page-based protection. The way in which the VM manager manipulates the hardware-based page protection to perform additional software-based page protection is hardware dependent.
- Virtual address translation. The algorithm the VM manager uses to translate a virtual address to a page table entry is hardware dependent.

## 6.4 In Conclusion

Windows NT's VM manager implements a sophisticated virtual memory system. It gives each process access to a large number of virtual addresses, protecting one process's memory from another's but allowing processes to share memory efficiently and with a great degree of control. With appropriate access rights, a process can also manage the address space of other processes, a feature exploited by the environment subsystems. Advanced capabilities are also available, such as mapped files and the ability to sparsely allocate memory. The Win32 environment subsystem makes many of the NT virtual memory capabilities available to applications in its 32-bit API.

The VM manager implements page-based memory protection that augments the protection processors provide. Shared memory regions are implemented as objects, and their use is thus controlled and monitored by the security mechanisms that protect all objects. Additionally, a process can add page-based protections to selected portions of shared memory.

The VM manager's implementation relies on lazy-evaluation techniques whenever possible to avoid performing unnecessary and time-consuming operations unless they are required. This is one of several optimizations the VM manager uses to ensure fast and efficient memory access.

The next chapter takes a step inward and downward to the NT kernel, the true center of Windows NT.