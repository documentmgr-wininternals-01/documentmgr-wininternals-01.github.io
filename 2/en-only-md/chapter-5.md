# Memory Management

In this chapter, you'll learn how Microsoft Windows NT implements virtual memory and how it manages the subset kept in physical memory. These jobs involve two primary tasks:

- Translating, or mapping, a process's virtual address space into physical memory so that when a thread running in the context of that process reads or writes to the virtual address space, the correct physical address is updated
- Paging some of the contents of memory to disk when it becomes over-committed—that is, when running threads or system code try to use more physical memory than is currently available—and bringing the contents back into physical memory when needed

Although the details by which the hardware maps virtual memory onto physical memory create some differences in the way Windows NT accomplishes these tasks, in this chapter I'll focus primarily on the platform-independent characteristics of the memory manager that are the same on both x86 and Alpha systems. (I'll point out any significant differences as they come up.)

In addition to providing 32-bit virtual memory management, the memory manager provides a core set of services on which the various Windows NT environment subsystems are built. These services include memory mapped files (internally called section objects), copy-on-write memory, and support for applications using large, sparse address spaces. In this chapter, I'll summarize these basic services and review pertinent concepts such as reserved versus committed memory and shared memory. I'll also describe the internal structure and components that make up the memory manager, including key data structures and algorithms.

## Services the Memory Manager Provides

The memory manager provides a set of system services to environment subsystems to allocate and free virtual memory, share memory between processes, map files into memory, flush virtual pages to disk, retrieve information about a range of virtual pages, change their protection, and lock them into memory.

Like other Windows NT executive services, the memory management services allow their caller to supply a process handle, indicating the particular process whose virtual memory is to be manipulated. The caller can thus manipulate both its own memory or (with the proper permissions) that of another process. For example, as explained in Chapter 4, one process can create another, giving itself the right to manipulate the child process's virtual memory. Thereafter, the parent process can allocate, deallocate, read, and write memory on behalf of the child process by calling virtual memory services and passing a handle to the child process as an argument. This feature is used by subsystems to manage the memory of their client processes, and it is also key for implementing debuggers—since debuggers must be able to read and write to the memory of the process being debugged.

Most of these services are exposed through the Win32 API. The Win32 API has three groups of functions for managing memory in applications: page granularity virtual memory functions (Virtualxxx), memory-mapped file functions (CreateFileMapping, MapViewofFile), and heap functions (Heapxxx and the older interfaces Localxxx and Globalxxx). (I'll describe the heap manager later in this section.)

The memory manager also provides a number of services to device drivers (and other kernel-mode system code), such as allocating and deallocating physical memory and locking pages in physical memory for direct memory access (DMA) transfers. These functions begin with the prefix Mm. In addition, though not strictly part of the memory manager, the executive support routines that begin with Ex that are used to allocate and deallocate from the system heaps (paged and nonpaged pool) as well as manipulate look-aside lists. I'll touch on these topics later in this chapter, in the section "System Memory Pools" on page 227.

Although I'll be referring to Win32 functions and kernel-mode memory management and memory allocation routines provided for device drivers, I won't cover the interface and programming details, since this book describes the internal operations of these functions. Refer to the Win32 application programming interface (API) and Device Driver Kit (DDK) documentation on MSDN for a complete description of the available functions and their interfaces.

## Reserving and Committing Virtual Memory

Windows NT provides an optional two-phase approach to memory allocation—applications can first reserve address space and then commit storage in that address space (either in the paging file or by mapping a view of a mapped file). Or they can reserve and commit in the same function call. These services are exposed through the Win32 VirtualAlloc and VirtualAllocEx functions.

Reserved memory is simply a way for a thread to reserve a range of virtual addresses for future use. You reserve address space, but you commit storage. Accessing reserved memory results in an access violation because there's no committed storage behind the memory to contain or store the data. Committed memory, in contrast, is memory for which the memory manager has corresponding disk storage, called the backing store. Accessing committed memory results in the page being brought into physical memory (if it isn't already there).

Pages in a process address space are either free (not committed or reserved, and inaccessible), reserved, or committed. Committed pages are either private (and thus inaccessible to any other process) or mapped into a view of a section (which might or might not be mapped by other processes). Sections are described in the next section as well as in the “Section Objects” section on page 298.

You can decommit storage and/or release address space with the VirtualFree or VirtualFreeEx functions. The difference between decommittal and release is similar to the difference between reservation and committal—decommitted memory is still reserved, but released memory is neither committed nor reserved. (It's free.)

Using the two-step process of reserving and committing memory can reduce page file usage by deferring committing storage until needed. Reserving memory is a relatively fast and inexpensive operation under Windows NT because it doesn't consume any page file space (a precious system resource) or process page file quota (a limit on the page file space a process can consume). All that need to be updated or constructed are the relatively small internal data structures that represent the state of the process address space. (I'll explain these data structures, called virtual address space descriptors, or VADs, later in the chapter.)

Reserving and then committing memory is useful for applications that need a potentially large contiguous memory buffer; rather than committing page file storage for the entire region, the address space can be reserved and then committed later when needed. An application of this technique in the operating system is the user-mode stack for each thread. When a thread is created, a stack is reserved. (1 MB is the default; you can override this size with the CreateThread function call or on an imagewide basis by using the /STACK linker flag.) However, only two pages are committed: one for the initial page in the stack and one as a guard page to trap references beyond the end of the committed portion of the stack and automatically expand it.

Windows NT aligns each region of reserved process address space to begin on an integral boundary defined by the value of the system allocation granularity, which can be retrieved from the Win32 GetSystemInfo function. Currently, this value is 64 KB on all systems. This size was chosen so that if support were added for future processors with large page sizes (for example, up to 64 KB), the risk of requiring changes to applications that made assumptions about allocation alignment would be reduced. (Windows NT kernel-mode code is not subject to the same restrictions; it can reserve memory on the basis of page granularity.)

Finally, when you reserve a region of address space, Windows NT ensures that the size of the region is a multiple of the system page size, whatever that might be. For example, since x86 systems use 4-KB pages, if you tried to reserve a region of memory 18 KB in size, the actual amount reserved on an x86 system would be 20 KB. (On x86 systems only, Windows NT does make use of the 4-MB “large page” feature of the x86 architecture to map NTOSKRNL.EXE in system address space.)

## Shared Memory and Mapped Files

As is true with most modern operating systems, Windows NT provides a mechanism to share memory among processes and the operating system. Shared memory can be defined as memory visible to more than one process or that is present in more than one virtual address space. For example, if two processes compile C programs, it would make sense to load the compiler into memory only once, and when another process invokes it, simply map the second process's virtual addresses to the physical page frames already occupied by the compiler, as illustrated in Figure 5-1.

Each process would still maintain its private memory areas in which to store private data, but the compiler code and unmodified data pages could be shared without harm. As I'll explain later, this kind of sharing happens by default on Windows NT because executable images are mapped as read-only sections and therefore the code portion is never written to and any read/write data is marked copy-on-write. (See the section "Copy-on-Write" on page 224 for more information.)

The underlying primitives in the memory manager used to implement shared memory are called section objects. In the Win32 API, they are called file mapping objects. The internal structure and implementation of section objects are described later in the chapter (beginning on page 298).

![](images/page_246_image_1.webp)

Figure 5-1

Sharing memory between processes

This fundamental primitive in the memory manager is used to map virtual addresses to pages on disk, whether that is in the page file or in some other file that an application wants to access as if it were in memory. A section can be opened by one process or by many; in other words, section objects don't necessarily imply shared memory.

A section object can be connected to an open file on disk (called a mapped file) or to a chunk of the paging file (to provide shared memory). To create a section object, call the Win32 CreateFileMapping function, specifying the file handle to map it to (-1 for a page file backed section), and optionally a name and security descriptor. If the section has a name, other processes can open it with OpenFileMapping. Or you can grant access to section objects through handle inheritance or handle duplication. Device drivers can also manipulate section objects with the ZwOpenSection, ZwMapViewOfSection, and ZwUnmapViewOfSection functions. (See the Windows NT DDK documentation for details.)

A Windows NT section object can refer to files that are much larger than can fit in the address space of a process. (If the paging file backs a section object, sufficient space must exist in the paging file to contain it.) Therefore, to access a section object, a process can map only the portion of the section object that it requires (called a view of the section) by calling the MapViewOfFile function and then specifying the range to map. Mapping views permits processes to conserve address space, since only the views of the section object needed at the time must be mapped into memory.

Win32 applications can use mapped files to conveniently perform I/O to files by simply making them appear in their address space. But user applications aren't the only consumers of section objects: the image loader uses section objects to map executable images, dynamic-link libraries (DLLs), and device drivers into memory, and the cache manager uses them to access data in cached files. (For information on how the cache manager integrates with the memory manager, see Chapter 8.)

How shared memory sections are implemented both in terms of address translation and the internal data structures is explained later in this chapter.

## Protecting Memory

Windows NT provides memory protection for processes and the operating system itself so that no user process can inadvertently corrupt the address space of another process (or the operating system itself). Windows NT affords this protection in four primary ways.

First, all systemwide data structures and memory pools used by kernel-mode components of the system can be accessed only while in kernel mode—user-mode threads can't access these pages. If they attempt to do so, the hardware generates a fault, which in turn the memory manager reports to the thread as an access violation.

NOTE In contrast, Microsoft Windows 95 and Microsoft Windows 98 have some pages in system address space that are writable from user mode, thus allowing an errant application to corrupt key system data structures and crash the system.

Second, each process has a separate, private address space, protected from being accessed by any thread belonging to another process (except when shared memory is being used, in which case just the shared pages can be seen by more than one process). Each time a thread references an address, the virtual memory hardware, in concert with the Windows NT memory manager, intervenes and translates the virtual address into a physical one. By controlling how virtual addresses are translated, Windows NT can ensure that threads running in one process don't inappropriately access a page belonging to another process.

Third, in addition to the implicit protection virtual-to-physical address translation offers, all processors supported by Windows NT provide some form of hardware-controlled memory protection (such as read/write, read-only, and so on); the exact details of such protection vary according to the processor. For example, code pages in the address space of a process are marked read-only and are thus protected from modification by user threads. Table 5-1 lists the memory protection options defined in the Win32 API. (See the VirtualProtect, VirtualProtectEx, VirtualQuery, and VirtualQueryEx functions.)

And finally, shared memory section objects have standard Windows NT access control lists (ACLs) that are checked when processes attempt to open them, thus limiting access of shared memory to those processes with the proper rights. Security also comes into play when a thread creates a section to contain a mapped file. To create the section, the thread must have at least read access to the underlying file object or the operation will fail.

Once a thread has successfully opened a handle to a section, its actions are still subject to the memory manager and the hardware-based page protections described earlier. A thread can change the page-level protection on virtual pages in a section if the change doesn't violate the permissions in the ACL for that section object. For example, the memory manager allows a thread to change the pages of a read-only section to have copy-on-write access, but not to have read/write access. The copy-on-write access is permitted because it has no effect on other processes sharing the data.

These four primary memory protection mechanisms are part of the reason that Windows NT has the reputation of being a robust, reliable operating system that is impervious and resilient to application errors.

Table 5-1 Memory Protection Options Defined in the Win32 API

| Attribute | Description |
| --- | --- |
| PAGE_NOACCESS | Any attempt to read from, write to, or execute code in this region causes an access violation. |
| PAGE_READONLY | Any attempt to write to or execute code in memory causes an access violation, but reads are permitted. |
| PAGE_READWRITE | The page is readable and writable—no action will cause an access violation. |
| PAGE_EXECUTE* | Any attempt to read from or write to code in memory in this region causes an access violation, but execution is permitted. |
| PAGE_EXECUTE_READ* | Any attempt to write to code in memory in this region causes an access violation, but executes and reads are permitted. |
| PAGE_EXECUTE_READWRITE* | The page is readable, writable, and executable—no action will cause an access violation. |
| PAGE_WRITECOPY | Any attempt to write to memory in this region causes the system to give the process a private copy of the page of physical storage. Attempts to execute code in memory in this region cause an access violation. |
| PAGE_EXECUTE_WRITECOPY | Any attempt to write to memory in this region causes the system to give the process a private copy of the page of physical storage. |
| PAGE_GUARD | Any attempt to read from or write to a guard page raises an EXCEPTION_GUARD_PAGE exception and turns off the guard page status. Guard pages thus act as a one-shot alarm. |

\* Execute-only access is not implemented by the x86 or Alpha architecture and so is not supported by Windows NT in any practical sense. Instead, these processors always allow readable pages to be executed.

## Copy-On-Write

Copy-on-write page protection is an optimization the memory manager uses to conserve physical memory. When a process maps a copy-on-write view of a section object that contains read/write pages, instead of making a process private copy at the time the view is mapped (as the Digital OpenVMS operating system does), the memory manager defers making a copy of the pages until the page is modified. All modern UNIX systems use this technique as well. For example, as shown in Figure 5-2, two processes are sharing three pages, each marked copy-on-write.

![](images/page_250_image_1.webp)

Figure 5-2 The "before" of copy-on-write protection

If a thread in either process writes to the page, a memory management fault is generated. The memory manager sees that the write is to a copy-on-write page, so instead of reporting the fault as an access violation, it allocates a new read/write page in physical memory (backing the page in the paging file), copies the contents of the original page to the new page, updates the corresponding page-mapping information (explained later in this chapter) in this process only to point to the new location, and dismisses the exception, thus causing the instruction that generated the fault to be reexecuted. This time, the write operation succeeds, but as shown in Figure 5-3 on the next page, the newly copied page is now private to the process that did the writing and isn't visible to the other processes still sharing the copy-on-write page. Each new process that writes to that same shared page will also get its own private copy.

Copy-on-write is used to implement breakpoint support in debuggers. For example, by default, code pages start out as read-only. If a programmer sets a breakpoint while debugging a program, however, the debugger must add a breakpoint instruction to the code. It does this by first changing the protection on the page to copy-on-write and then changing the instruction stream. The memory manager then immediately creates a private copy of the code page for the process whose thread set the breakpoint, while other processes continue using the unmodified code page.

Copy-on-write is one example of an evaluation technique known as lazy evaluation that the memory manager uses as often as possible. Lazy-evaluation algorithms avoid performing an expensive operation until absolutely required—if the operation is never required, no time is wasted on it.

![](images/page_251_image_1.webp)

## Figure 5-3

The "after" of copy-on-write protection

The POSIX subsystem takes advantage of copy-on-write. Typically, when a UNIX application calls the fork function to create another process, the first thing that the new process does is call the exec function to reinitialize the address space with an executable program. Instead of copying the entire address space on fork, the new process shares the pages in the parent process by marking them copy-on-write. If the child writes to the data, a process private copy is made. If not, the two processes continue sharing and no copying takes place. One way or the other, the memory manager copies only the pages the process tries to write to rather than the entire address space.

To examine the rate of copy-on-write faults, see the Memory: Write Copies/Sec performance counter.

## Heap Functions

A heap is a region of one or more pages that can be subdivided and allocated in smaller chunks by a set of functions provided by the heap manager (described on page 233). Every process starts out with a default process heap (usually 1 MB in size, unless specified otherwise in the image file by using the /HEAP linker flag). This size is just the initial reserve, however—it will expand automatically as needed. Several Win32 functions that might need to allocate temporary memory blocks as well as Win32 applications use this process default heap. Processes can also create additional private heaps with the HeapCreate function. When a process no longer needs a private heap, it can recover the virtual address space by calling HeapDestroy. Only a private heap created with HeapCreate—not the default heap—can be destroyed during the life of a process.

To allocate memory from the default heap, a thread must obtain a handle to it by calling GetProcessHeap. (This function returns the address of the data structure that describes the heap, but callers should never rely on that.) With a heap handle, a thread can then call HeapAlloc and HeapFree to allocate and free memory blocks from that heap. The heap manager also provides an option for each heap to serialize allocations and deallocations so that multiple threads can call heap functions simultaneously without corrupting heap data structures. The default process heap is set to have this serialization by default (though you can override this on a case-by-case basis). For additional private heaps, a flag passed to HeapCreate is used to specify whether serialization should be performed.

For more information on the heap functions, see the Win32 API reference documentation on MSDN or Chapter 9 in Jeffrey Richter's book Advanced Windows (third edition, Microsoft Press, 1997).

## System Memory Pools

At system initialization, the memory manager creates two dynamically sized memory pools that the kernel-mode components use to allocate system memory:

\- Nonpaged pool Consists of ranges of system virtual addresses that are guaranteed to be resident in physical memory at all times and thus can be accessed from any address space without incurring paging I/O.

\- Paged pool A region of virtual memory in system space that can be paged in and out of the system process's working set. Because of this flexibility, there is no guarantee that an address within the paged portion of the system will not cause a page fault. For this reason, data structures that are accessed at interrupt request levels (IRQLs) at dispatch/DPC level or above must be allocated from nonpaged pool. (IRQLs are explained in Chapter 3.)

Both memory pools are located in the system part of the address space and are mapped to the same virtual address in every process. (In Table 5-9 on page 248, you'll find out where in the system memory they start.) The executive provides routines to allocate and deallocate from these pools; for information on these routines, see the functions that start with ExAllocatePool in the Windows NT DDK documentation.

There are two types of nonpaged pools: one for general use and a small one (four pages) reserved for emergency use when nonpaged pool is full and the caller can't tolerate allocation failures. Uniprocessor systems have two paged pools; multiprocessor systems have four. Having more than one paged pool reduces the frequency of system code blocking on simultaneous calls to pool routines.

Both nonpaged and paged pool grow automatically to a system-defined maximum computed at system boot time. The initial size of these pools is also calculated during system initialization and depends on memory size. You can override the initial size of these pools by changing HKLM\System...\Control\Session Manager\Memory Management\NonPagedPoolSize or\PagedPoolSize from 0 (which causes the system to compute the size) to the size desired in bytes. You can't, however, increase the system-defined maximum size.

The computed sizes are stored in four global system variables, three of which are exposed as performance counters. These three, as well as the two registry keys that can alter the sizes, are listed in Table 5-2.

Table 5-2 System Pool Size Variables and Performance Counters

| System Variable | Performance Counter | Registry Key to Override | Description |
| --- | --- | --- | --- |
| MmSizeOfNonPaged-PoolInBytes | Memory: Pool Nonpaged Bytes | HKLM\\System...\\Control\\SessionManager\\NonPagedPoolSize | Current size of nonpaged pool |
| MmMaximumNon-PagedPoolInBytes | Not available | Not available | Maximum size of nonpaged pool |
| MmSizeOfPagedPool-InBytes | Memory: Pool Paged Bytes | HKLM\\System...\\Control\\Session Manager\\Paged-PoolSize | Maximum (virtual) size of paged pool |
| MmPagedPoolPage (number of pages) | Memory: Pool Paged Resident Bytes | Not applicable | Current physical (resident) size of paged pool |

![](images/page_254_image_1.webp)

## EXPERIMENT: Monitoring Pool Usage

The Memory performance counter object has separate counters for the size of nonpaged pool and paged pool (both virtual and physical). In addition, the Poolmon utility (shipped in the \support\debug directory on the Windows NT retail CD-ROM as well as in the DDK) allows you to monitor the detailed usage of nonpaged and paged pool. To do so, you must have the internal Enable Pool Tagging option selected. (Pool tagging is always turned on in the checked build.) You should be aware that this option disables pool quota checking, which can result in processes going beyond their paged and nonpaged pool quota. To turn on pool tagging, run the Gflags utility in the Windows NT Resource Kit and select Enable Pool Tagging, as shown here:

![](images/page_254_image_4.webp)

Then click Apply and reboot the system. After the system reboots, run Poolmon; you should see a display like the one at the top of the following page.

(continued)

## EXPERIMENT: Monitoring Pool Usage continued

![](images/page_255_image_2.webp)

The highlighted lines represent changes to the display. (You can disable the highlighting feature.) Type ? while Poolmon is running to bring up its help screen. You can configure which pools you want to monitor (paged, nonpaged, or both) and the sort order. Also, the command-line options are shown, which allow you to monitor specific structures (or everything but one structure type). For example, the command poolmon -iCM will monitor only structures of type CM (the configuration manager, another name for the registry). The columns have the following meanings:

| Column | Explanation |
| --- | --- |
| Tag | Four-byte tag given to the pool allocation |
| Type | Pool type (paged or nonpaged pool) |
| Allocs | Count of all allocations (The number in parentheses shows the difference in the Allocs column since the last update.) |
| Frees | Count of all Frees (The number in parentheses shows the difference in the Frees column since the last update.) |
| Diff | Allocs minus Frees |
| Bytes | Total bytes consumed by this structure type (The number in parentheses shows the difference in the Bytes column since the last update.) |
| Per Alloc | Size in bytes of a single instance of this structure type |

Windows NT also provides a fast memory allocation mechanism called look-aside lists. The basic difference between pools and look-aside lists is that although general pool allocations can vary in size, a look-aside list contains only fixed-sized blocks. Look-aside lists can be either pagable or nonpagable, so they are allocated from paged or nonpaged pool. So although the general pools are

![](images/page_256_image_2.webp)

## EXPERIMENT: Viewing the System Look-Aside Lists

You can display the contents and sizes of the various system look-aside lists with the kernel debugger !lookaside command. The following excerpt is from the output of this command:

```fortran
KDx86> !lookaside
:
:
Lookaside "Ntfs!NtfsScbDataLookasideList" @ 8021f790 "Ntfs"
    Type = 0011 PagedPool RaiseIfAllocationFailure
    Current Depth = 0 Max Depth = 4
    Size = 320 Max Alloc = 1280
    AllocateMisses = 0 FreeMisses = 0
    TotalAllocates = 0 TotalFrees = 0
    Hit Rate = 0% Hit Rate = 0%
Total NonPaged currently allocated for above lists = 4864
Total NonPaged potential for above lists = 4608
Total Paged currently allocated for above lists = 952
Total Paged potential for above lists = 2896
ExpSmallNPagedLookasideLists @ 8014bbc0

    Nonpaged 32 bytes @ 8014bbc0
        Current Depth = 4 Max Depth = 4
        Size = 32 Max Alloc = 128
        AllocateHits = 59574 FreeHits = 59578
        TotalAllocates = 61419 TotalFrees = 60585
        Hit Rate = 96% Hit Rate = 98%

    Nonpaged 64 bytes @ 8014bbe8
        Current Depth = 4 Max Depth = 4
        Size = 64 Max Alloc = 256
        AllocateHits = 38009 FreeHits = 38013
        TotalAllocates = 45042 TotalFrees = 41655
        Hit Rate = 84% Hit Rate = 91%
:
```

more flexible in terms of what they can supply, look-aside lists are faster because you don't have to search for free memory that fits a varying size allocation (unless the look-aside list is empty, in which case the system must allocate from the normal paged or nonpaged pool). Also, look-aside lists are generally accessed by using fast atomic processor exchange instructions instead of by using mutexes or spinlock acquisition.

By default, eight nonpaged and eight paged look-aside lists are created at system initialization time, with size allocations starting at 32 and going up to 256 in multiples of 32 bytes. Executive components and device drivers can create look-aside lists that match the size of frequently allocated data structures. For information on the functions involved in creating, deleting, and using look-aside lists, see the DDK documentation.

## Digging into the Memory Manager

Now that we've reviewed the basic services the memory manager provides, we're ready to begin our exploration of its internal structure and operation.

## Components

The memory manager is part of the Windows NT executive and therefore exists in the file NTOSKRNL.EXE. No parts of the memory manager exist in the hardware abstraction layer (HAL). The memory manager consists of the following components:

A set of executive system services for allocating, deallocating, and managing virtual memory, most of which are exposed through the Win32 API or kernel-mode device driver interfaces.

A translation-not-valid and access fault trap handler for resolving hardware-detected memory management exceptions and making virtual pages resident on behalf of a process.

■ Several support routines that run in the context of six different kernel-mode system threads:

☐ The balance set manager (priority 16), which runs once per second, drives the overall memory management policies, such as working set trimming, aging, and modified page writing. It works in conjunction with system threads to do the actual work.

☐ The process/stack swapper (priority 23) performs both process and kernel thread stack inswapping and outswapping. It is awakened by the balance set manager and by the thread-scheduling code in the kernel when an inswap or outswap operation needs to take place.

☐ The modified page writer (priority 17) writes dirty pages on the modified list back to the appropriate paging files. This thread is awakened when the size of the modified list needs to be reduced.

☐ The mapped page writer (priority 17) writes dirty pages in mapped files to disk. This second modified page writer thread is needed because it can generate page faults that result in requests for free pages. If there were no free pages and there was one modified page writer thread, the system would deadlock waiting for free pages.

☐ The dereference segment thread (priority 18) is responsible for system cache and page file growth.

☐ The zero page thread (priority 0) zeros out pages on the free list so that a cache of zero pages is available to satisfy future demand-zero page faults.

Each of these components is covered in more detail later in the chapter.

Built on top of the memory manager is the Windows NT heap manager, a set of functions that allocate and deallocate variable amounts of memory (not on a page-size granularity). A heap is simply a region of reserved address space that is committed and parceled out as needed. The heap manager functions exist in two places: NTDLL.DLL and NTOSKRNL.EXE. The subsystem APIs (such as the Win32 heap APIs) use the copy in NTDLL, and various executive components and device drivers use the copy in NTOSKRNL.

Although not documented, the heap manager supports a number of internal validation checks that you can enable on a systemwide or a per-image basis by using the Gflags utility in the Windows NT Resource Kit. Many of the flags are self-explanatory in terms of what they cause the heap manager to do. In general, enabling these flags will cause invalid use or corruption of the heap to be caught either by returning an error code to the caller or by raising an exception.

## Internal Synchronization

Like all other components of the Windows NT executive, the memory manager is fully reentrant and supports simultaneous execution on multiprocessor systems—that is, it doesn't permit two threads to acquire resources in such a way that they corrupt each other's data. To accomplish the goal of being fully re-entrant, the memory manager uses several different internal synchronization mechanisms to control access to its own internal data structures, such as spinlocks and executive resources. (Synchronization objects are discussed in Chapter 3.)

Systemwide resources to which the memory manager must synchronize access include the page frame number (PFN) database (controlled by a spin-lock), section objects and the system working set (controlled by executive resources), page file creation (controlled by a mutex), as well as other internal structures. Per-process memory management data structures are synchronized using two mutexes: the working set lock and the address creation lock. The address creation lock is held while the process is being created. The working set lock is held while changes are made to the virtual address space descriptors (VADs) and working set lists. (I'll describe both VADs and working set lists later in this chapter.)

## Tuning the Memory Manager

Like most of Windows NT, the memory manager implements a self-tuning approach in that it attempts to provide optimal system performance for varying workloads and system sizes and types. Many internal “knobs” and control values affect policy decisions the memory manager makes in this process of self-tuning. A few are in the registry, but the majority are undocumented global variables accessible only from kernel mode.

WARNING Although you'll find references to many of these knobs, you shouldn't change them. Windows NT has been tested to operate properly for the current possible permutations of these values that can be computed. Changing the registry might render the system unbootable. Changing the value of system variables on a running system can result in unpredictable system behavior, including system hangs or even crashes.

You can find the registry values that affect memory management under the HKLM\System...\Control\Session Manager\Memory Management key. For convenience, they're also listed in Table 5-3. (Windows NT 5.0 supplies additional values.) For more details on these registry values, see the Windows NT Resource Kit Registry Entries help file.

Most of the interesting tuning controls exist as system global variables (look for names beginning with Mm) that contain hard-coded, fixed values, or more often, values that are computed at system boot time on the basis of memory size and product type (that is, Windows NT Workstation or Windows NT Server). Examples of these variables include the sizing of system memory (paged pool, nonpaged pool, system cache, number of system page table entries), page read cluster size, counters that trigger working set trimming, and thresholds for the modified page writer.

Table 5-3 Registry Variables That Affect the Memory Manager

| Registry Value | Description |
| --- | --- |
| ClearPageFileAtShutdown | Specifies whether inactive pages in the paging file are filled with zeros when the system stops. This is a security feature. |
| DisablePagingExecutive | Specifies whether user-mode and kernel-mode drivers and kernel-mode system code can be paged to disk when not in use. If the value of this entry is 1, drivers and the kernel must remain in physical memory. If the value is set to 0 (the default), they can be paged to disk as needed. |
| IoPageLockLimit | Specifies the limit of the number of bytes that can be locked for I/O operations. When this value is 0, the system uses the default (512 KB). The maximum value is approximately the equivalent of physical memory minus 7 MB. |
| LargeSystemCache | Affects whether the file system cache or the working sets of processes are given priority for space in memory. (You can adjust this value only on Windows NT Server.) |
| NonPagedPoolSize | Indicates initial size of nonpaged pool in bytes. When this value is 0, the system calculates the value. |
| PagedPoolSize | Indicates maximum size of paged pool in bytes. When the value of this entry is 0, the system calculates the value. |
| NonPagedPoolQuota | Indicates maximum nonpaged pool that can be allocated by any process (in megabytes). If the value of this entry is set to 0, the system calculates the value. |
| PagedPoolQuota | Indicates maximum paged pool that can be allocated by any process (in megabytes). If the value of this entry is set to 0, the system calculates the value. |
| SystemPages | Indicates number of system page table entries reserved for mapping I/O buffers, device drivers, kernel thread stacks, or pages for programmed I/O into the system address space. If the value is 0, the system calculates the value. |

The current memory sizes that determine whether Windows NT considers a system to have a small, medium, or large amount of memory are listed in Table 5-4. (These values are likely to increase over time as memory prices continue to fall and the typical memory size on PCs increases.)

Table 5-4 Values That Determine System Memory Size

| Size | x86 | Alpha |
| --- | --- | --- |
| Small | ≤19 MB | ≤31 MB |
| Medium | 20–32 MB | Can't occur |
| Large | ≥32 MB if Windows NT Workstation≥64 MB if Windows NT Server | Same as x86 |

## Determining the System Memory Size

Because device drivers (as well as other Windows NT kernel-mode components) might make resource allocation and run-time policy decisions based on these values, the following kernel-mode routines have been provided (and are documented in the DDK):

| Function | Description |
| --- | --- |
| MmQuerySystemSize | Returns whether the machine has a small, medium, or large amount of available memory. |
| MmIsThisAnNtAsSystem | Returns TRUE for Windows NT Server and Windows NT Server, Enterprise Edition, and FALSE for Windows NT Workstation. (This routine's name contains a vestige of the original product name planned for Windows NT Server: "Windows NT Advanced Server.") |

## Examining Memory Usage

The Memory and Process performance counter objects provide access to most of the details about system and process memory utilization. Throughout the chapter, I'll include references to specific performance counters that contain information related to the component being described. For a general overview of how to interpret these counters, see Chapter 12, "Detecting Memory Bottle-necks," in the Windows NT Workstation Resource Guide.

Besides Performance Monitor, a number of tools in Windows NT and in the Windows NT Resource Kit display different subsets of memory usage information. I've included relevant examples and experiments throughout the chapter. One particularly interesting experiment, “Accounting for Physical Memory” (on page 288), shows how to account for the physical memory on a Windows NT system by using the available Drivers and Pstat tools. Although you can’t track all the memory with 100 percent accuracy, you can get a good idea of how processes and the various components of the operating system use memory.

One word of caution, however—different utilities use varying and sometimes inconsistent or confusing names when displaying memory information. The following experiment illustrates this point. (I'll explain the terms used in this example in subsequent sections.)

![](images/page_262_image_3.webp)

## EXPERIMENT: Viewing System Memory Information

Both the Task Manager Performance tab and the Windows NT Diagnostics utility (WINMSD.EXE) Memory tab display the same system memory information. The following screen shot shows the Performance tab of the Windows NT Task Manager.

![](images/page_262_image_6.webp)

## EXPERIMENT: Viewing System Memory Information continued

Both PMON.EXE and PSTAT.EXE (available in the Windows NT Resource Kit as well as in the \support\debug directory on the retail Windows NT CD-ROM) display system and process memory information. The annotations in the output below explain the information reported. (For an explanation of the commit total and limit, see Table 5-7 on page 242.)

![](images/page_263_image_3.webp)

To see the specific usage of paged and nonpaged pool, use the Poolmon utility, which was described in the experiment on page 229.

## Address Space Layout

By default, each user process on Windows NT can have up to a 2-GB private address space; the operating system takes the remaining 2 GB. Windows NT Server, Enterprise Edition, has a boot-time option (supported only on x86 systems) that allows 3-GB user address spaces. The address space layout for x86 systems is shown in Figure 5-4. (The layout on Alpha systems is similar, except the 3-GB user space is not available.)

![](images/page_264_image_1.webp)

Figure 5-4

x86 virtual address space layouts

The 3-GB address space option (enabled by the /3GB flag in BOOT.INI), gives processes a 3-GB address space (leaving 1 GB for system space). This feature was added as a short-term solution to accommodate the need for applications such as database servers to keep more data in memory than could be done with a 2-GB address space. Windows NT 5.0 on Alpha alleviates this restriction with its support for 64-bit large memory addressing.

For a process to access the full 3-GB address space, the image file must have the IMAGE\_FILE\_LARGE\_ADDRESS\_AWARE flag set in the image header. Otherwise, Windows NT reserves the third gigabyte so that the application won't see virtual addresses greater than 0x7FFFFFFF. You can set this flag by using IMAGECFG.EXE (in the \support directory on the Windows NT Server, Enterprise Edition, CD-ROM) or by specifying the new linker flag /LARGEADDRESSAWARE when building the executable. This flag has no effect when running the application on a system with a 2-GB user address space.

## Virtual Address Space in Windows 95 and Windows 98

The virtual address space for Windows 95 and Windows 98 is organized a bit differently from that of Windows NT. It also provides a 4-GB virtual 32-bit address space, allocating a 2-GB private address space to each process; but it divides the remaining 2 GB between system space (1 GB) and a single shared user space for all shared memory sections (1 GB), as shown in Figure 5-5.

![](images/page_265_image_3.webp)

Figure 5-5

Virtual address space layout in Windows 95 and Windows 98

The 1-GB shared region is writable from user mode, so any Win32 process can write to shared memory sections or mapped files, even if they don't have that section object (file mapping object in Win32 terms) open. Windows NT, on the other hand, places shared memory sections inside the private process address space, thus avoiding this security hole. Also, since all MS-DOS and Win16 applications are in this same shared 1-GB region, Win32 processes can corrupt the address space of Win16 and MS-DOS applications in Windows 95 and Windows 98.

![](images/page_266_image_1.webp)

NOTE Windows NT 5.0 on Alpha systems supports an extension called Very Large Memory (or VLM) that allows user processes to allocate memory beyond the 32-bit address space limit. This support is being provided by a new set of Win32 VLM functions that return a 64-bit pointer. These functions allow a process to allocate up to 28 GB of additional virtual memory and use it to map files (such as large databases) into memory. Only data is allowed in the large memory area, however—not code. Also, pages mapped in this area are not pagable—once the data is read in, it can’t be paged out. Thus, VLM doesn’t provide true general-purpose 64-bit virtual memory addressing for user processes. However, Microsoft has announced plans to provide a true 64-bit implementation of Windows NT for Alpha and IA64 (Merced) systems. For more information on this and other enhancements coming in Windows NT 5.0, see Chapter 10.

## User Address Space Layout

Table 5-5 details the layout of the 2-GB Windows NT user process address space.

Table 5-5 Windows NT User Process Address Space Layout

| Range | Size | Function |
| --- | --- | --- |
| 0x0 through 0xFFFF | 64 KB | No-access region to aid programmers in avoiding incorrect pointer references; attempts to access an address within this range will cause an access violation. |
| 0x10000 through 0x7FFEFFFF | 2 GB minus at least 192 KB | The private process address space. |
| 0x7FFDE000 through 0x7FFDEFFF | 4 KB | Thread environment block (TEB) for first thread. (See Chapter 4.) Additional TEBs are created at the page prior to this page (starting at address. 0x7FFDD000 and working backward). |
| 0x7FFDF000 through 0x7FFDFFFF | 4 KB | Process environment block (PEB). (See Chapter 4.) |
| 0x7FFE0000 through 0x7FFE0FFF | 4 KB | Shared user data page. This read-only page is mapped to a page in system space that contains information such as system time, clock tick count, and version number. This page exists so that this data is directly readable from user mode without requiring a kernel-mode transition. |

(continued)

Table 5-5 continued

| Range | Size | Function |
| --- | --- | --- |
| 0x7FFE1000 through 0x7FFEFFFF | 60 KB | No-access region (remainder of 64-KB region following shared user data page). |
| 0x7FFF0000 through 0x7FFFFFFF | 64 KB | No-access region that prevents threads from passing buffers that straddle the user/system space boundary. MmUserProbeAddress contains the start of this page. |

The system variables shown in Table 5-6 define the range of the user address space.

Table 5-6 Windows NT User Address Space System Variables

| System Variable | Description | x86 2-GB User Space | Alpha 2-GB User Space | x86 3-GB User Space |
| --- | --- | --- | --- | --- |
| MmHighest-UserAddress | Highest user address (The highest usable address is actually less because of TEBs and PEBs.) | 0x7FFEFFFF | 0x7FFEFFFF | 0xBFFEFFFF |
| MmUser-ProbeAddress | Highest user address +1 (used in probing accessibility of user buffers) | 0x7FFF0000 | 0x7FFF0000 | 0xBFFF0000 |

The performance counters listed in Table 5-7 provide information about total system virtual memory utilization.

Table 5-7 Windows NT Virtual Memory Use Performance Counters

| Performance Counter | System Variable | Description |
| --- | --- | --- |
| Memory: Committed Bytes | MmTotalCommittedPages | The amount of committed private address space that has a backing store |
| Memory: Commit Limit | MmTotalCommitLimit | The amount (in bytes) of memory that can be committed without increasing the size of the paging file (Page files are extensible.) |
| Memory: % Committed Bytes in Use | MmTotalCommittedPages / MmTotalCommitLimit | Ratio of committed bytes to commit limit |

You can obtain the address space utilization of a single process via the process performance counters in Table 5-8.

Table 5-8 Windows NT Address Space Use for Single Process's Performance Counters

| Performance Counter | Description |
| --- | --- |
| Process: Virtual Bytes | Total size of the process address space (including shared as well as private pages) |
| Process: Private Bytes | Size of the private (nonshared) committed address space (same as Process: Page File Bytes) |
| Process: Page File Bytes | Size of the private (nonshared) committed address space (same as Process: Private Bytes) |
| Process: Peak Page File Bytes | Peak of Process: Page File Bytes |

There is also a performance object named Process Address Space that is not displayed by Performance Monitor. There are 32 counters that identify the address space usage of the selected process. For each of the four types of process address space (Image, Mapped, Reserved, and Unassigned), eight separate counters exist (No Access, Read Only, Read/Write, Write Copy, Executable, Exec Read Only, Exec Read/Write, and Exec Write Copy). In addition, there are counters for the total process address space reserved and free. For even more details about user address space layouts, you can query the Image performance object to report per-image (for example, DLLs) memory utilization.

![](images/page_268_image_5.webp)

## EXPERIMENT: Viewing Process Memory Utilization

Try examining the various process memory performance counters listed in Tables 5-7 and 5-8 with Performance Monitor. You can also use several other utilities to examine process physical and virtual memory usage.

For example, start Task Manager (type Ctrl-Shift-Esc), and click the Processes tab. Then from the View menu, choose Select Columns. Select Memory Usage and Virtual Memory Size, and then click OK. You should see a display like the one at the top of the following page.

Keep in mind that the VM Size column is not the process virtual memory size, but rather the process private virtual size (the same as the Process: Private Bytes performance counter described in Table 5-8).

(continued)

Viewing Process Memory Utilization continued

![](images/page_269_image_2.webp)

Also, as you'll discover in the section on working sets, the Mem Usage column counts shared pages in each process's memory usage total.

The Process Viewer utility (PVIEWER.EXE in the Windows NT Resource Kit; PVIEW.EXE in Visual C++ or the Platform Software Development Kit [SDK]) can display per-process address space details. (The source of this utility is one of the Win32 sample programs on MSDN.) Click the Start button, and work through the Programs, Resource Kit, and Diagnostics menus. Click on Process Viewer, select a process, and click the Memory Detail button. You should see something like the top screen shot on page 245. Try clicking on the User Address Space For list box—you can select the address space used by the image alone or by loaded DLLs.

The Process Explode utility (PVIEW.EXE in the Resource Kit) displays the same information as Process Viewer (in a slightly different form) plus 15 additional process performance counters, including quota information. (See the screen shot at the bottom of page 245.) This utility can also show process and thread security information, as described in Chapter 6.

Thread Priority
● Highest
● Above Normal
● Normal
● Below Normal
● Idle

Thread Information

User PC Value.
Start Address

## Process Viewer

| Exit |
| --- |
| Memory Detail |
| Lill Process |
| Refresh |

Computer \imf1

| Process | Processor Time | Privileged | User |
| --- | --- | --- | --- |
| systay (0x48) | 0:00:00 046 | 33% | 67% |
| TASKMGR (0x9b) | 0:00:06 906 | 70% | 30% |
| WINLOGON (0x23) | 0:00:00 765 | 84% | 16% |
| WINWORD (0x7d) | 0:01 17.968 | 16% | 84% |

<table><tr><td colspan="2">Process Memory Used</td><td>Priority</td></tr><tr><td>Working Set</td><td>6848 KB</td><td>Very High</td></tr><tr><td>Hours Ago</td><td>3594 KB</td><td>Normal</td></tr></table>

## Memory Details

Process: WINWORD [0x74]

<table><tr><td>Total:</td><td>17568 KB</td><td>Writeable:</td><td>416 KB</td></tr><tr><td>Inaccessible:</td><td>0 KB</td><td>Writeable (Not Written):</td><td>212 KB</td></tr><tr><td>Read Only:</td><td>3400 KB</td><td>Executable:</td><td>13540 KB</td></tr><tr><td colspan="2">Mapped Commit</td><td colspan="2">Private Commit</td></tr><tr><td>Total:</td><td>2036 KB</td><td>Total:</td><td>2684 KB</td></tr><tr><td>Inaccessible:</td><td>0 KB</td><td>Inaccessible:</td><td>0 KB</td></tr><tr><td>Read Only:</td><td>1420 KB</td><td>Read Only:</td><td>4 KB</td></tr><tr><td>Writeable:</td><td>176 KB</td><td>Writeable:</td><td>2664 KB</td></tr><tr><td>Writeable (Not Written):</td><td>0 KB</td><td>Writeable (Not Written):</td><td>0 KB</td></tr><tr><td>Executable:</td><td>440 KB</td><td>Executable:</td><td>16 KB</td></tr><tr><td colspan="4">Virtual Memory Counts</td></tr><tr><td>Working Set:</td><td>6848 KB</td><td>Virtual Size:</td><td>41520 KB</td></tr><tr><td>Peak Working Set:</td><td>8956 KB</td><td>Peak Virtual Size:</td><td>45692 KB</td></tr><tr><td>Private Pages:</td><td>3496 KB</td><td>Fault Count:</td><td>4 KB</td></tr></table>

## Process Explode

<table><tr><td>Process Id</td><td>125</td><td>WINWORD EX</td></tr><tr><td colspan="3">Objects</td></tr><tr><td>Process Objects</td><td>32</td><td></td></tr><tr><td>Thread Objects</td><td>210</td><td></td></tr><tr><td>Event Objects</td><td>551</td><td></td></tr><tr><td>Semaphore Objects</td><td>127</td><td></td></tr><tr><td>Mutex Objects</td><td>51</td><td></td></tr><tr><td>Section Objects</td><td>240</td><td></td></tr></table>

<table><tr><td colspan="2">125 WINWORD.EXE</td></tr><tr><td colspan="2">Thread Data</td></tr><tr><td colspan="2">User PcValue 0x77e7276a</td></tr><tr><td colspan="2">Start Address 0x77f052cc</td></tr><tr><td></td><td>#Cnixt Sw</td></tr><tr><td>#3</td><td>49714</td></tr><tr><td>124</td><td>Thread Times</td></tr><tr><td>65</td><td>E 202.12093</td></tr><tr><td>187</td><td>F 0:00-13937</td></tr><tr><td></td><td>U 0:01.06.171</td></tr></table>

C. Highest

Above Norma

Normal

Below Normal

Lowest

Dynamic 14

Process

Thread

PToten

<table><tr><td>Base Priority</td><td colspan="2">Times</td></tr><tr><td>Normal</td><td>E</td><td>2 02 12 093</td></tr><tr><td>High</td><td>K</td><td>0.00 14 453</td></tr><tr><td>Idle</td><td>U</td><td>0 01 07 218</td></tr></table>

User Address Space

| TotalImageCor | 17968 Kb |
| --- | --- |
| NoAccess | 0 Kb |
| ReadOnly | 3400 Kb |
| ReadWrite | 416 Kb |
| WriteCopy | 212 Kb |
| Execute | 13540 Kb |
| Mapped Commi | 2116 Kb |
| NoAccess | 0 Kb |
| ReadOnly | 1420 Kb |
| ReadWrite | 208 Kb |
| WriteCopy | 0 Kb |
| Execute | 438 Kb |

| Private Commit | 2696 Kb |
| --- | --- |
| NoAccess | 0 Kb |
| ReadOnly | 4 Kb |
| ReadWrite | 2676 Kb |
| WriteCopy | 0 Kb |
| Execute | 16 Kb |

[Button Icon]

Refresh Time 20:15:00 703
Vm Counts

<table><tr><td colspan="2">Vm Counts</td></tr><tr><td>Peak Vsize</td><td>46712 Kb</td></tr><tr><td>V size</td><td>43636 Kb</td></tr><tr><td>Fault Count</td><td>5014</td></tr><tr><td>Peak WS</td><td>8956 Kb</td></tr><tr><td>WS</td><td>7124 Kb</td></tr><tr><td>Peak PF</td><td>3612 KB</td></tr><tr><td>PF</td><td>3508 Kb</td></tr><tr><td>Private Pg</td><td>3508 KB</td></tr><tr><td>Peak Paged</td><td>35 Kb</td></tr><tr><td>Paged</td><td>33 Kb</td></tr><tr><td>Peak Non</td><td>6 Kb</td></tr><tr><td>NonPaged</td><td>5 Kb</td></tr></table>

Pooled Quotas

| Peak Paged | 1250 Kb |
| --- | --- |
| Cur Paged | 1191 Kb |
| Lim Paged | 1536 Kb |
| Peak Non | 500 Kb |
| Cur Non | 492 Kb |
| Lim Non | 524 Kb |
| Peak PF | 35368 Kb |
| Cur PF | 33440 Kb |
| Lim PF | Unlimited |

Refresh

## System Address Space Layout

This section describes the detailed layout and contents of system space. Figure 5-6 shows the overall structure on x86 and Alpha systems with a 2-GB system space. (The details of x86 systems with a 1-GB system space are included later in this section.)

| 80000000 | System code (NTOSKRNL, HAL, boot drivers) and initial nonpaged pool on some systems |
| --- | --- |
| A0000000 | System mapped views (e.g., WIN32K.SYS) |
| A3000000 | Unused – no access |
| C0000000 | Process page tables and page directory |
| C0400000 | Hyperspace and process working set list |
| C0800000 | Unused – no access |
| C0C00000 | System working set list |
| C1000000 | System cache |
| E1000000 | Paged pool |
| EB000000 (min) | System PTEs |
|  | Nonpaged pool expansion |
| FFBE0000 | Crash dump information |
| FFC00000 | HAL usage |

<table><tr><td colspan="2">Alpha</td></tr><tr><td>80000000</td><td>System code (NTOSKRNL, HAL, boot drivers) and initial nonpaged pool</td></tr><tr><td>C0000000</td><td>Process page tables and page directory</td></tr><tr><td>C1000000</td><td>Hyperspace and process working set list</td></tr><tr><td>C2000000</td><td>Unused – no access</td></tr><tr><td>C3000000</td><td>System working set list</td></tr><tr><td>C4000000</td><td>System cache</td></tr><tr><td>DE000000</td><td>System mapped views (e.g., WIN32K.SYS)</td></tr><tr><td>E1000000</td><td>Paged pool</td></tr><tr><td>EB000000 (min)</td><td>System PTEs</td></tr><tr><td rowspan="2">FDFEC000</td><td>Nonpaged pool expansion</td></tr><tr><td>Crash dump information and HAL usage</td></tr></table>

## Figure 5-6

x86 and Alpha system space layout (not proportional)

Although the order and sizes differ, both architectures have the same basic components in system space:

■ System code Contains the operating system image, HAL, and device drivers used to boot the system.

■ System mapped views Used to map WIN32K.SYS, the loadable kernel-mode part of the Win32 subsystem, as well as kernel-mode graphics drivers it uses. (See Chapter 2 for more information on WIN32K.SYS.)

■ Process page tables and page directory Structures that describe the mapping of virtual addresses.

\- Hyperspace A special region used to map the process working set list and to temporarily map other physical pages for such operations as zeroing a page on the free list (when the zero list is empty and a zero page is needed), invalidating page table entries in other page tables (such as when a page is removed from the standby list), and on process creation to set up a new process's address space.

■ System working set list The working set list data structures that describe the system working set.$^{1}$

■ System cache Pages used to map files open in the system cache. (See Chapter 8 for detailed information about the cache manager.)

■ Paged pool Pagable system memory heap.

■ System page table entries (PTEs) Pool of system PTEs used to map system pages such as I/O space, kernel stacks, and memory descriptor lists. You can see how many system PTEs are available by examining the value of the Memory: Free System PTEs counter in Performance Monitor.

\- Nonpaged pool Nonpagable system memory heap, usually existing in two parts—one in the lower end of system space and one in the upper end.

■ Crash dump information Reserved to record information about the state of a system crash.

■ HAL reserved System memory reserved for HAL-specific structures.

The rest of this section consists of three tables that list the detailed structure of system space. Table 5-9 on the following page lists the global system variables that contain start and end addresses of various system space regions. Some of these regions are fixed—some are computed at system boot time on the basis of memory size and whether the system is running Windows NT Workstation or Windows NT Server. Table 5-10 lists the structure of system space on x86 systems. And Table 5-11 on page 250 lists the structure of system space on Alpha systems.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. Internally, the system working set is called the system cache working set. This term is misleading, however, because it includes not only the system cache but also the paged pool, pagable system code and data, and pagable driver code and data.</span></small>

Table 5-9 System Variables That Describe System Space Regions

| System Variable | Description | x86 2-GB System Space | x86 1-GB System Space | Alpha 2-GB System Space |
| --- | --- | --- | --- | --- |
| MmSystemRange-Start | Start address of system space | 0x80000000 | 0xC0000000 | 0x80000000 |
| MmSystemCache-WorkingSetList | System working set list | 0xC0C00000 | 0xC0C00000 | 0xC3000000 |
| MmSystemCache-Start | Start of system cache | 0xC1000000 | 0xC1000000 | 0xC4000000 |
| MmSystemCache-End | End of system cache | Calculated | Calculated | Calculated |
| MmPagedPoolStart | Start of paged pool | 0xE1000000 | 0xE1000000 | 0xE1000000 |
| MmPagedPoolEnd | End of paged pool | Calculated (maximum size is 192 MB) | Calculated (maximum size is 192 MB) | Calculated (maximum size is 240 MB) |
| MmNonPaged-SystemStart | Start of system PTEs | Calculated (lowest value is 0xEB000000) | Calculated | Calculated (lowest value is 0xEB000000) |
| MmNonPaged-PoolStart | Start of non-paged pool | Calculated | Calculated | Calculated |
| MmNonPagedPool-ExpansionStart | Start of non-paged pool expansion | Calculated | Calculated | Calculated |
| MmNonPagedPool-End | End of non-paged pool | 0xFFBE0000 | 0xFFBE0000 | 0xFDFE0000 |

Table 5-10 x86 System Space

| Range | Size | Function |
| --- | --- | --- |
| 0x80000000 through 0x9FFFFFFF | 512 MB | System code used to boot the system (NTOSKRNL.EXE, HAL.DLL, boot drivers) and the initial part of nonpaged pool. On x86 systems with a 2-GB system space and 32 MB or more of RAM (64 MB in Windows NT 5.0), the first 4 MB is mapped using an x86 large page PTE. |
| 0xA0000000 through 0xA2FFFFFFF | 48 MB | Space for system mapped views (currently used to map WIN32K.SYS, the kernel-mode portion of the Win32 subsystem, as well as the kernel-mode graphics drivers it uses). |
| 0xA3000000 through 0xBFFFFFFF | 464 MB | Unused on most Windows NT systems (will be used by Terminal Server on Windows NT 5.0). |
| 0xC0000000 through 0xC03FFFFFF | 4 MB | Process page tables (page directory is at 0xC03000000 and is 4 KB in size). This is per-process data mapped in system space. |
| 0xC0400000 through 0xC07FFFFFF | 4 MB | Working set list and hyperspace. This is per-process data mapped in system space. |
| 0xC08000000 through 0xC0BFFFFFF | 4 MB | Unused. |
| 0xC0C00000 through 0xC0FFFFFFF | 4 MB | System working set list. |
| 0xC1000000 through 0xE0FFFFFFF | 512 MB (maximum) | System cache (size calculated at boot time). |
| 0xE1000000 through 0xECFFFFFF* | 192 MB (maximum) | Paged pool (size calculated at boot time). |
| 0xEB000000 through 0xFFBDFFFF | 331.875 MB (339,840 KB) | System PTEs and nonpaged pool (size calculated at boot time). |
| 0xFFBE0000 through 0xFFFFFFF | 4.125 MB (4224 KB) | Crash dump structures and private HAL data structures. |

\* Because paged pool is limited by the start address of the region containing nonpaged pool and the system PTEs, it can go beyond address 0xEB000000 only if those addresses aren't used.

Table 5-11 Alpha System Space

| Range | Size | Function |
| --- | --- | --- |
| 0x80000000 through 0xBFFFFFFF | 1024 MB | System code used to boot the system (NTOSKRNL.EXE, HAL.DLL, boot drivers) and the initial part of nonpaged pool |
| 0xC0000000 through 0xC01FFFFF | 2 MB | Process page tables (The page directory is at 0xC01800000 and is 8 KB in size, though only 1 KB is used.) |
| 0xC0200000 through 0xC0FFFFFFF | 14 MB | Unused |
| 0xC1000000 through 0xC1FFFFFFF | 16 MB | Working set list and hyperspace |
| 0xC20000000 through 0xC2FFFFFFF | 16 MB | Unused (in Windows NT 5.0, used for VLM PTEs) |
| 0xC3000000 through 0xC3FFFFFFF | 16 MB | System working set list |
| 0xC4000000 through 0xDDFFFFFFF | 416 MB (maximum) | System cache (size calculated at boot time) |
| 0xDE000000 through 0xE0FFFFFFF | 48 MB | Space for system mapped views (currently used only to map WIN32K.SYS, the kernel-mode portion of the Win32 subsystem) |
| 0xE1000000 through 0xEFFFFFFF* | 240 MB (maximum) | Paged pool (size calculated at boot time) |
| 0xEB000000 through 0xFDFE0000 | 304.125 MB (311,424 KB) | System PTEs and nonpaged pool (size calculated at boot time) |
| 0xFDFE0000 through 0xFFFFFFF | 31.875 MB (32,640 KB) | Crash dump structures and private HAL data structures |

\* Because paged pool is limited by the start address of the region containing nonpaged pool and the system PTEs, it can go beyond address 0xEB000000 only if those addresses aren't used.

## Address Translation

Now that you've seen how Windows NT structures the 32-bit virtual address space, let's look at how it maps these address spaces to real physical pages.$^{2}$ I'll describe what happens when such a translation doesn't resolve to a physical memory address (paging) and explain how Windows NT manages physical memory via working sets and the page frame database.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. The CPU hardware architecture dictates much of what is described in this section. For more details on the structures used to perform address translation, see the appropriate processor hardware documentation (such as the Intel486 Microprocessor Family Programmer's Reference Manual or the Alpha AXP Architecture Reference Manual).</span></small>

User applications reference 32-bit virtual addresses. The CPU, using data structures the memory manager creates and maintains, translates virtual addresses into physical addresses. For example, Figure 5-7 shows three consecutive virtual pages mapped to three physically discontinuous pages.

The dashed line connecting the virtual pages to the PTEs in Figure 5-7 represents the indirect relationship between virtual pages and physical memory. Virtual addresses are not mapped directly to physical ones. Instead, as you'll discover in this section, each virtual address is associated with a system-space structure called a page table entry (PTE), which contains the physical address to which the virtual one is mapped.

![](images/page_276_image_3.webp)

Figure 5-7 Mapping virtual addresses to physical memory

NOTE Kernel-mode code (such as device drivers) can reference physical memory addresses by mapping them to virtual addresses. For more information, see the memory descriptor list (MDL) support routines described in the DDK documentation.

Throughout the remainder of this section, I'll explain the details of how Windows NT accomplishes this mapping.

## Translating a Virtual Address

Windows NT uses a two-level page table structure (as defined in the x86 and Alpha architectures) to translate virtual to physical addresses. A 32-bit virtual address is interpreted as three separate components—the page directory index, the page table index, and the byte index—that are used as indexes into the structures that describe page mappings, as illustrated in Figure 5-8.

![](images/page_277_image_5.webp)

## Figure 5-8

Components of a 32-bit virtual address

The differences in field width between the x86 and Alpha platforms are dictated by the page size for each platform. For example, on x86 systems, the byte index is 12 bits, since pages are 4096 bytes ( $2^{12} = 4096$ ). On Alpha systems, the byte index is 13 bits, since pages are 8192 bytes ( $2^{13} = 8192$ ).

The page directory index is used to locate the page table in which the virtual address's PTE is located. The page table index is used to locate the PTE, which, as mentioned earlier, contains the physical address to which a virtual page maps. The byte index finds the proper address within that physical page. Figure 5-9 shows the relationship of these three values and how they are used to map a virtual address into a physical address.

![](images/page_278_image_1.webp)

Figure 5-9

Translating a valid virtual address (x86-specific)

The following basic steps are involved in translating a virtual address:

1. The memory management hardware locates the page directory for the current process. On each process context switch, the hardware is told the address of a new process page directory, typically by the operating system setting a special CPU register.

2. The page directory index is used as an index into the page directory to locate the page directory entry that describes the location of the page table needed to map the virtual address.

3. The page table index is used as an index into the page table to locate the PTE that describes the location of the virtual page in question.

4. The PTE is used to locate the page. If the page is valid, it contains the physical page number, or page frame number, of the page in physical memory that contains the virtual page. If the page is not valid, the memory management fault handler locates the page and tries to make it valid. (See the section on page fault handling on page 265.) If the page can't be made valid (for example, because of a protection fault), the fault handler generates an access violation or a bug check.

5. When the PTE is pointed to a valid page, the byte index is used to locate the address of the desired data within the physical page.

Now that you have the overall picture, let's look at the detailed structure of page directories, page tables, and PTEs.

## Page Directories

Each process has a single page directory, a page the memory manager creates to map the location of all page tables for that process. The physical address of the process page directory is stored in the kernel process (KPROCESS) block but is also mapped virtually at address 0xC0300000 on x86 systems (0xC0180000 on Alpha systems), since nearly all code running in kernel mode references virtual addresses, not physical ones. (For more detailed information about KPROCESS and other process data structures, refer to Chapter 4.)

The CPU knows the location of the page directory page because a special register (CR3 on x86, PDR on Alpha) inside the CPU that is loaded by the operating system contains the physical address of the page directory. Each time a context switch occurs to a thread that is in a different process than that of the currently executing thread, this register is loaded from KPROCESS by the context-switch routine in the kernel. Context switches between threads in the same process do not result in reloading the physical address of the page directory because all threads within the same process share the same process address space.

The page directory is composed of page directory entries (PDEs), each of which is currently 4 bytes long and describes the state and location of all the possible page tables for that process. (As described later in the chapter, page tables are created on demand, so the page directory for most processes points only to a small set of page tables.) The format of a PDE is not repeated here, since it is mostly the same as a hardware PTE (shown on page 258).

On x86 systems, 1024 page tables are required to describe the full 4-GB virtual address space. The process page directory that maps these page tables contains 1024 PDEs. Therefore, the page directory index needs to be 10 bits wide ( $2^{10} = 1024$ ). On Alpha systems, only 256 page tables are needed to map 4 GB, because pages are twice as large as on x86 systems (and each page table maps twice as many pages).

![](images/page_280_image_1.webp)

## EXPERIMENT: Examining the Page Directory and PDEs

You can see the physical address of the currently running process's page directory by examining the DirBase field in the !process kernel debugger output:

```txt
Physical address of PDE
KDx86> !process
PROCESS 80145880 | Cid: 0000 Peb: 00000000 ParentCid: 0000
DirBase: 00030000 ObjectTable: 80695668 TableSize: 126.
Image: Idle
VadRoot 0 Clone 0 Private 0. Modified 0. Locked 0.
80145A3C MutantState Locked OwningThread 0
Process Lock Owned by Thread 0
.
```

You can see the page directory's virtual address by examining the kernel debugger output for the PTE of a particular virtual address, as shown here:

```txt
Virtual address of PDE
Contents of PDE
KDx86> !pte 50001
00050001 - PDE at C0300000
contains 00700067
pfn 00700 --DA--UW
PTE at C0000140
contains 00E63047
pfn 00E63 --D--UWV
PFN of page
table page State and
protection of
page table
page
```

The PTE part of the kernel debugger output is defined in the section "Page Table Entries" on the following page.

## Process and System Page Tables

Before referencing a byte within a page with the byte offset, the CPU first needs to be able to find the page that contains the desired byte of data. To do this, the operating system constructs another page of memory that contains the mapping information needed to find the desired page containing the data. This page of mapping information is called a page table. Because Windows NT provides a private address space for each process, each process has its own set of process page tables to map that private address space, since the mappings will be different for each process.

The page tables that describe system space are shared among all processes, however. When a process is created, system space page directory entries are initialized to point to the existing system page tables. But as shown in Figure 5-10, not all processes have the same view of system space. For example, if paged pool expansion requires the allocation of a new system page table, the memory manager doesn't go back and update all the process page directories to point to the new system page table. Instead, it updates the process page directories when the processes reference the new virtual address.

Thus, a process can take a page fault when referencing paged pool that is in fact physically resident because its process page directory doesn't yet point to the new system page table that describes the new area of pool. Page faults don't occur when accessing nonpaged pool, even though it too can be expanded, because Windows NT builds enough system page tables to describe the maximum size during system initialization.

System PTEs are not an infinite resource—Windows NT calculates how many system PTEs to allocate based on the memory size. You can see how many system PTEs are available by examining the value of the Memory: Free System PTEs counter in Performance Monitor. You can also override the calculation made at boot time by setting the registry value HKLM\System...\Control-\Session Manager\SystemPages to the number of PTEs you want. However, the maximum that Windows NT will allocate is 50,000 on x86 systems and 20,000 on Alpha systems.

## Page Table Entries

As mentioned earlier, page tables are composed of an array of page table entries (PTEs). You can use the !pte command in the kernel debugger to examine PTEs. (See the experiment “Translating Addresses” on page 263.) Valid PTEs (the kind we’ll be discussing here; invalid PTEs are covered in a later section) have two main fields: the page frame number (PFN) of the physical page containing the data or of the physical address of a page in memory, and some flags that describe the state and protection of the page, as shown in Figure 5-11.

![](images/page_282_image_1.webp)

Figure 5-10

System and process-private page tables

NOTE In reality, hardware PTEs on Alpha systems are 64 bits in size. But since Windows NT assumes a 32-bit PTE, what the memory manager views as the 32-bit "hardware PTE" shown in Figure 5-11 is interpreted by the PALcode to construct the real 64-bit hardware PTE.

![](images/page_283_chart_1.webp)

![](images/page_283_chart_2.webp)

Alpha hardware PTE

Figure 5-11 Valid hardware PTEs

As you'll see later, the bits labeled Reserved in Figure 5-11 are used only when the PTE is not valid (the bits are interpreted by software). Table 5-12 briefly describes the hardware-defined bits in a valid PTE. Notice that not all bits apply to both platforms—those that don't are marked N/A.

Table 5-12 PTE Status and Protection Bits

| Name of Bit | Meaning on x86 | Meaning on Alpha |
| --- | --- | --- |
| Accessed | Page has been read. | N/A |
| Cache Disabled | Disables caching for that page. | N/A |
| Dirty | Page has been written to. | Before a page has been written to, this bit serves as a write-protect bit. After a page has been written to, this bit indicates that the page has been written to. |
| Global | Translation applies to all processes. (For example, a translation buffer flush won't affect this PTE.) | Translation applies to all processes. (For example, a translation buffer flush won't affect this PTE.) |
| Granularity Hints | N/A | Provides for mapping translations larger than the standard page size (8 KB), since these large pages must be virtually and physically aligned. |
| Large Page | Indicates that the PDE maps a 4-MB page (used to map NTOSKRNL). | N/A |
| Owner | Indicates whether user-mode code can access the page or whether the page is limited to kernel-mode access. | Indicates whether user-mode code can access the page or whether the page is limited to kernel-mode access. |
| Valid | Indicates whether the translation maps to a page in physical memory. | Indicates whether the translation maps to a page in physical memory. |
| Write Through | Disables caching of writes to this page so that changes are immediately flushed to disk. | Disables caching of writes to this page so that changes are immediately flushed to disk. |
| Write | On uniprocessor systems, indicates whether the page is read/write or read-only; on multiprocessor systems, indicates whether the page is writable. (The Write bit is stored in a reserved bit in the PTE.) | N/A |

Two bits worth describing in more detail relate to the differences in the way page protection and access information is represented on x86 and Alpha systems. On x86 systems, a hardware PTE contains a Dirty bit and an Accessed bit. The Accessed bit is clear if a physical page represented by the PTE hasn't been read or written; the processor sets this bit when the page is first read or written. The processor sets the Dirty bit only when a page is first written. In addition to those two bits, the x86 architecture has a Write bit that provides page protection—when this bit is clear, the page is read-only; when it is set, the page is read/write. If a thread attempts to write to a page with the Write bit clear, a memory management exception occurs and the memory manager's access fault handler (described in the next section) must determine whether the thread can write to the page (for example, if the page was really marked copy-on-write) or whether an access violation should be generated.

The Alpha platform uses these bits differently. First, it doesn't implement an Accessed or a Write bit in hardware. Second, the meaning of the Dirty bit differs from its meaning on x86 systems in that it's used for write protection. If this bit is clear, the page has never been written to and therefore might be read-only. If it's set, the page has been written to and therefore must have been a read/write page. When a thread attempts to write to a page on which the Dirty bit isn't set, a memory management exception occurs. Windows NT differentiates between a read-only page and a read/write page that hasn't been written to yet by using a reserved bit in the PTE (the Write bit) to store the protection of the page. In that way, it can determine whether the thread should be permitted to write to the page or whether an access violation should be generated.

Hardware PTEs on multiprocessor x86 systems have an additional Write bit implemented in software that is intended to avoid stalls when flushing the PTE cache (called the translation look-aside buffer) across processors. Basically, it serves the same function as the Dirty bit does on the Alpha platform, indicating that a page has been written to by a thread running on some processor or another.

On the hardware platforms currently supported by Windows NT, PTEs are always 4 bytes (32 bits) in size, so the number of PTEs per page table depends on the page size. On x86 systems, each page table contains 1024 PTEs (4096 bytes per page at 4 bytes per PTE) and therefore can map 1024 pages, for a total of 4 MB of data pages. On Alpha systems, each page table contains 2048 PTEs (8192/4), mapping a maximum of 2048 pages (a total of 16 MB of data pages).

The virtual address's page table index field indicates which PTE within the page table maps the data page in question. On x86 systems, the page table index is 10 bits wide, allowing you to reference up to 1024 PTEs. On Alpha systems, the page table index is 11 bits, because each page table contains 2048 PTEs. However, because Windows NT provides a 4-GB private virtual address space, more than one page table is needed to map the entire address space. To calculate the number of page tables required to map the entire 4-GB process virtual address space, divide 4 GB by the virtual memory mapped by a single page table. Recall that each page table on an x86 system maps 4 MB of data pages. Therefore, on x86 systems, 1024 page tables (4 GB/4 MB) are required to map the full 4-GB address space. On Alpha systems, each page table maps 16 MB, so only 256 page tables (4 GB/16 MB) are required.

## Byte Within Page

Once the memory manager has found the physical page in question, it must find the requested data within that page. This is where the byte index field comes in. The byte index field tells the CPU which byte of data in the page you want to reference. On x86 systems, the byte index is 12 bits wide, allowing you to reference up to 4096 bytes of data (the size of a page). On current Alpha systems, the page size is 8192 bytes of data, so the byte index field is 13 bits wide.

## Translation Look-Aside Buffer

As we've learned so far, each address translation requires two lookups: one to find the right page table in the page directory and one to find the right entry in the page table. Because doing two additional memory lookups for every reference to a virtual address would result in unacceptable system performance, most CPUs cache address translations so that repeated accesses to the same addresses don't have to be retranslated. Both the x86 and Alpha processors provide such a cache in the form of an array of associative memory called the translation look-aside buffer, or TLB. Associative memory, such as the TLB, is a vector whose cells can be read simultaneously and compared to a target value. In the case of the TLB, the vector contains the virtual-to-physical page mappings of the most recently used pages and the type of page protection applied to each page, as shown in Figure 5-12. Each entry in the TLB is like a cache entry, whose tag holds portions of the virtual address and whose data portion holds a physical page number, protection field, valid bit, and usually a dirty

![](images/page_287_image_1.webp)

## Figure 5-12

Accessing the translation look-aside buffer

bit indicating the condition of the page to which the cached PTE corresponds. If a PTE's global bit is set, the TLB entry is not invalidated on process context switches.

Virtual addresses that are used frequently are likely to have entries in the TLB, which provides extremely fast virtual-to-physical address translation and, therefore, fast memory access. If a virtual address isn't in the TLB, it might still be in memory, but multiple memory accesses are needed to find it, which makes the access time slightly slower. If a virtual page has been paged out of memory or if the memory manager changes the PTE, the memory manager must explicitly invalidate the TLB entry. If a process accesses it again, a page fault occurs and the memory manager brings the page back into memory and recreates an entry for it in the TLB.

To maximize the amount of common code, the memory manager treats all PTEs the same whenever possible, whether they are maintained by hardware or by software. For example, the memory manager calls a kernel routine when a PTE changes from invalid to valid. The job of this routine is to load this new PTE into the TLB in whatever hardware-specific manner the architecture requires. On Alpha systems, the software loads the new PTE. On x86 systems, the code is a NO-OP since the processor loads the TLB without any intervention from the software.

![](images/page_288_image_1.webp)

## EXPERIMENT: Translating Addresses

To clarify how address translation works, let's go through a real example of translating a virtual address on an x86 system, using the available tools in the kernel debugger to examine page directories, page tables, and PTEs. In this example, we'll use a process that has virtual address 0x50001 currently mapped to a valid physical address. In later examples, you'll see how to follow address translation for invalid addresses with the kernel debugger.

First let's convert 0x50001 to binary and break it into the three fields that are used to translate an address. In binary, 0x50001 is 101.0000.0000.0000.0001. Breaking into the component fields yields the following:

![](images/page_288_image_5.webp)

To start the translation process, the CPU needs the physical address of the process page directory, stored in the CR3 register while a thread in that process is running. You can display this address either by examining the CR3 register itself or by dumping the KPROCESS block for the process in question using the !process command, as shown here:

```txt
KDx86> !process
PROCESS 81555020 Cid: 0099 Peb: 7ffdf000 ParentCid: 0094
DirBase: 012f0000 ObjectTable: 80695ba8 TableSize: 46.
Image: IEXPLORE.EXE
.
.
.
Physical address of page directory
kdx86> r cr3
Cr3: 012F0000
```

(continued)

## EXPERIMENT: Translating Addresses continued

In this case, the page directory is stored at physical address 0x12-F0000. As shown in the preceding illustration, the page directory index field in this example is 0. Therefore, the PDE is at physical address 0x12F0000.

The kernel debugger !pte command displays the PDE and PTE that describe a virtual address, as shown here:

![](images/page_289_image_4.webp)

In the first column, the kernel debugger displays the PDE and in the second column the PTE. Notice that the PDE address is shown as a virtual address, not a physical address—as noted earlier, the process page directory starts at virtual address 0xC0300000 on x86 systems. Because we're looking at the first PDE in the page directory, the PDE address is the same as the page directory address.

The PTE is at virtual address 0xC0000140. You can compute this address by multiplying the page table index (0x50 in this example) by the size of a PTE: 0x50 multiplied by 4 equals 0x140. Because the memory manager maps page tables starting at 0xC0000000, adding 140 yields the virtual address shown in the kernel debugger output: 0xC0000140. The page table page is at PFN 0x700, and the data page is at PFN 0xe63.

The PTE flags are displayed to the right of the PFN number. For example, the PTE that describes the page being referenced has flags of D---UWV. D here stands for dirty (the page has been modified), U for user-mode page (as opposed to a kernel-mode page), W for writable page (rather than read-only), and V for valid. (The PTE represents a valid page in physical memory.)

## Page Fault Handling

In the preceding section, you saw how address translations are resolved when the PTE is valid. When the PTE valid bit is clear, this indicates that the desired page is for some reason not (currently) accessible to the process. This section describes the types of invalid PTEs and how references to them are resolved.

A reference to an invalid page is called a page fault. The kernel trap handler (introduced in Chapter 3 on page 81) dispatches this kind of fault to the memory manager fault handler (MmAccessFault) to resolve. This routine runs in the context of the thread that incurred the fault and is responsible for attempting to resolve the fault (if possible) or raise an appropriate exception. These faults can be caused by a variety of conditions, as listed in Table 5-13.

Table 5-13 Reasons for Access Faults

| Reason for Fault | Result |
| --- | --- |
| Accessing a page that is not resident in memory but is on disk in a page file or mapped file | Allocate a physical page and read the desired page from disk and into the working set |
| Accessing a page that is on the standby or modified list | Transition the page to the process or system working set |
| Accessing a page that has no committed storage (for example, reserved address, space or address space that is not allocated) | Access violation |
| Accessing a page from user mode that can be accessed only in kernel mode | Access violation |
| Writing to a page that is read-only | Access violation |
| Accessing a demand-zero page | Add a zero-filled page to the process working set |
| Writing to a guard page | Guard-page violation (if a reference to a user-mode stack, perform automatic stack expansion) |
| Writing to a copy-on-write page | Make process-private copy of page and replace original in process or system working set |
| Referencing a page in system space that is valid but not in the process page directory (for example, if paged pool expanded after the process page directory was created) | Copy page directory entry from master system page directory structure and dismiss exception (This fault is never pointed to by hardware.) |
| On a multiprocessor system, writing to a page that is valid but hasn’t yet been written to | Set dirty bit in PTE |

The following section described the four basic kinds of invalid PTEs that are processed by the access fault handler. Following that is an explanation of a special case of invalid PTEs, prototype page table entries, which are used to implement (potentially) shared pages.

## Invalid PTEs

The following list details the four kinds of invalid PTEs and their structure. (The x86 format is shown; the Alpha format is similar but not exactly the same in all cases.) Some of the flags are the same as those for a hardware PTE as described in Table 5-12 on page 259.

■ Page file The desired page resides within a paging file. An in-page operation is initiated, as illustrated here:

![](images/page_291_image_7.webp)

Demand zero The desired page must be satisfied with a page of zeros. The pager looks at the zero page list. If the list is empty, the pager takes a page from the standby list and zeros it. The PTE format is the same as the page file PTE shown above, but the page file number and offset are zeros.

■ Transition The desired page is in memory on either the standby, modified, or modified-no-write list. The page is removed from the list and added to the working set, as shown here:

![](images/page_292_chart_2.webp)

\- Unknown The PTE is zero, or the page table doesn't yet exist. In both cases, this means you should examine the virtual address descriptors (VADs) to determine whether this virtual address has been reserved. If so, page tables are built to represent the newly committed address space. (See the discussion of VADs on page 273.)

## Prototype PTEs

If a page can be shared between two processes, the memory manager relies on a software structure called prototype page table entries (prototype PTEs) to map these potentially shared pages. An array of prototype PTEs is created when a section object is first created. These prototype PTEs are part of the segment structure, described at the end of this chapter.

When a process first references a page mapped to a view of a section object (recall that the VADs are created only when the view is mapped), the memory manager uses the information in the prototype PTE to fill in the real PTE used for address translation in the process page table.

When a shared page is made valid, both the process PTE and the prototype PTE point to the physical page containing the data. To track the number of process PTEs that reference a valid shared page, a counter in the PFN database entry (described on page 285) is incremented. Thus, the memory manager can determine when a shared page is no longer referenced by any page table and thus can be made invalid and moved to a transition list or written out to disk.

When a page is invalidated, the PTE in the process page table is filled in with a special PTE that points to the prototype PTE entry that describes the page, as shown in Figure 5-13.

![](images/page_293_image_2.webp)

Figure 5-13

Structure of an invalid PTE that points to the prototype PTE

Thus, when the page is later accessed, the memory manager can locate the prototype PTE using the information encoded in this PTE, which in turn describes the page being referenced. A shared page can be in one of five different states as described by the prototype PTE entry:

■ Active/valid The page is in physical memory as a result of another process that accessed it.

■ Transition The desired page is in memory on the standby or modified list.

Demand zero The desired page should be satisfied with a page of zeros.

■ Page file The desired page resides within a page file.

\- Mapped file The desired page resides within a mapped file.

Although the format of these prototype PTE entries is the same as that of the real PTE entries described earlier in the chapter, these prototype PTEs are not used for address translation—they are a layer between the page table and the page frame database and never appear directly in page tables. (The only type of “real” PTE that doesn’t show up in a prototype PTE entry is the prototype PTE entry itself.)

By having all the accessors of a potentially shared page point to a prototype PTE to resolve faults, the memory manager can manage shared pages without needing to update the page tables of each process sharing the page. For example, a shared code or data page might be paged out to disk at some point. When the memory manager retrieves the page from disk, it needs only to update the prototype PTE to point to the page's new physical location—the PTEs in each of the processes sharing the page remain the same (with the valid bit clear and still pointing to the prototype PTE).

Figure 5-14 illustrates two virtual pages in a mapped view. One is valid, and the other is invalid and in the page file. As shown, the first page is valid and is pointed to by the process PTE and the prototype PTE. The second page is in the paging file—the prototype PTE contains its exact location. The process PTE (and any other processes with that page mapped) points to this prototype PTE.

![](images/page_294_image_3.webp)

Figure 5-14

Prototype page table entries

## In-Paging I/O

In-paging I/O occurs when a read operation must be issued to a file (paging or mapped) to satisfy a page fault. Also, since page tables are pagable, the processing of a page fault can incur additional page faults when the system is loading the page table page that contains the PTE or the prototype PTE that describes the original page being referenced.

The in-page I/O operation is synchronous—that is, the thread waits on an event until the I/O completes—and is not interruptible by asynchronous procedure call (APC) delivery. The pager uses a special modifier in the I/O request function to indicate paging I/O. Upon completion of paging I/O, the I/O system sets an event, which wakes up the pager and allows it to continue in-page processing.

While the paging I/O operation is in progress, the faulting thread does not own any critical memory management synchronization objects. This allows other threads within the process to issue virtual memory functions and handle page faults while the paging I/O takes place. But it also exposes a number of interesting conditions that the pager must recognize when the I/O completes:

Another thread in the same process or a different process could have faulted the same page (called a collided page fault and described in the next section).

\- The page could have been deleted (and remapped) from the virtual address space.

■ The protection on the page could have changed.

The fault could have been for a prototype PTE, and the page that maps the prototype PTE could be out of the working set.

The pager handles these conditions by saving enough state on the thread's kernel stack before the paging I/O request such that when the request is complete, it can detect these conditions and, if necessary, dismiss the page fault without making the page valid. When the faulting instruction is reissued, the pager is again invoked and the PTE is reevaluated in its new state.

## Collided Page Faults

The case when another thread or process faults a page that is currently being in-paged is known as a collided page fault. The pager detects and handles collided page faults optimally since they are common occurrences in multithreaded systems. If another thread or process faults the same page, the pager detects the collided page fault, noticing that the page is in transition and that a read is in progress. (This information is in the PFN database entry.) In this case, the pager issues a wait operation on an event specified in the PFN database entry. The thread that first issued the I/O needed to resolve the fault initialized this event.

When the I/O operation completes, all threads waiting on the event have their wait satisfied. The first thread to acquire the PFN database lock is responsible for performing the in-page completion operations. These operations consist of checking I/O status to ensure the I/O operation completed successfully, clearing the read-in-progress bit in the PFN database, and updating the PTE element.

When subsequent threads acquire the PFN database lock to complete the collided page fault, the pager recognizes that the initial updating has been performed as the read-in-progress bit is clear and checks the in-page error flag in the PFN database element to ensure that the in-page I/O completed successfully. If the in-page error flag is set, the PTE is not updated and an in-page error exception is raised in the faulting thread.

## Page Files

Windows NT 4.0 supports up to 16 paging files on x86 systems and 16 on Alpha systems. When the system boots, the session manager process (described in Chapter 2) reads the list of page files to open by examining the registry value HKLM\System...\Control\Session Manager\Memory Management\Paging-Files. Once open, the page files can't be deleted while the system is running, because the System process (also described in Chapter 2) maintains an open handle to each page file.

![](images/page_296_image_4.webp)

## EXPERIMENT: Viewing System Page Files

To view the list of page files, look in the registry at HKLM\System...\Control\Session Manager\Memory Management\PagingFiles. To add or remove page files, use Control Panel's System applet. Click the Performance tab, and click the Virtual Memory Change button.

To add a new page file, Control Panel uses the (internal only) NtCreate-PagingFile system service defined in NTDLL.DLL. Page files are always created as noncompressed files (even if the directory they are in is compressed). To keep new page files from being deleted, a handle is duplicated into the System process so that when the handle to the new page file is closed by the creating process, the page file will still be open by another process.

The memory management system keeps track of page file usage on a global basis, termed commitment, and on a per-process basis as page file quota. Commitment and page file quota are charged whenever virtual addresses that require backing store from the paging file are committed. Once the global commit limit has been reached, allocating virtual memory will fail.

The performance counters listed in Table 5-14 allow you to examine page file usage on a system-wide or per-page-file basis.

Table 5-14 Page File Performance Counters

| Performance Counter | Description |
| --- | --- |
| Memory: Committed Bytes | Number of bytes of virtual (not reserved) memory that has been committed. |
| Memory: Commit Limit | Number of bytes of virtual memory that can be committed without having to extend the paging file(s); if the paging file(s) can be extended, this limit is soft. |
| Paging File: % Usage | Percentage of the paging file committed. |
| Paging File: % Usage Peak | Highest percentage of the paging file committed. |

![](images/page_297_image_3.webp)

## EXPERIMENT: Viewing Page File Usage with Task Manager

You can also view system page file and memory usage performance counters with Task Manager by clicking its Performance tab. You'll see the following counters related to page files:

![](images/page_297_image_6.webp)

## Virtual Address Descriptors

The memory manager uses a demand-paging algorithm to know when to load pages into memory, waiting until some thread references an address and incurs a page fault before retrieving the page from disk. Like copy-on-write, demand paging is a form of lazy evaluation—waiting to perform a task until it is required.

The memory manager uses lazy evaluation not only to bring pages into memory but also to construct the page tables required to describe new pages. For example, when a thread commits a large region of virtual memory with VirtualAlloc, the memory manager could immediately construct the page tables required to access the entire range of allocated memory. But what if some of that range is never accessed? Creating page tables for the entire range would be a wasted effort. Instead, the memory manager waits to create a page table until a thread incurs a page fault, and then it creates a page table for that page. This method significantly improves performance for processes that reserve and/or commit a lot of memory but access it sparsely.

With the lazy-evaluation algorithm, allocating even large blocks of memory is a fast operation. This performance gain is not without its trade-offs, however: when a thread allocates memory, the memory manager must respond with a range of addresses for the thread to use. Because the memory manager doesn't build page tables until the thread actually accesses the memory, it can't look there to determine which virtual addresses are free. To solve this problem, the memory manager maintains another set of data structures to keep track of which virtual addresses have been reserved in the process's address space and which have not. These data structures are known as virtual address descriptors (VADs). For each process, the memory manager maintains a set of VADs that describes the status of the process's address space. VADs are structured as a self-balancing binary tree to make lookups efficient. A diagram of a VAD tree is shown in Figure 5-15 on the following page.

When a process reserves address space or maps a view of a section, the memory manager creates a VAD to store any information supplied by the allocation request, such as the range of addresses being reserved, whether the range will be shared or private, whether a child process can inherit the contents of the range, and the page protection applied to pages in the range.

![](images/page_299_image_1.webp)

Figure 5-15 Virtual address descriptors

When a thread first accesses an address, the memory manager must create a PTE for the page containing the address. To do so, it finds the VAD whose address range contains the accessed address and uses the information it finds

![](images/page_299_image_4.webp)

## EXPERIMENT: Viewing Virtual Address Descriptors

You can use the kernel debugger's !vad command to view the VADs for a given process. First find the address of the root of the VAD tree with the !process command. Then specify that address to the !vad command, as shown in the following example:

```txt
KDx86> !process 73
Searching for Process with Cid == 73
PROCESS 80568020  Cid: 0073     Peb: 7ffdf000   ParentCid: 002b
    DirBase: 022a4000   ObjectTable: 805fc008   TableSize:  30.
    Image: atsvc.exe
    VadRoot 80565108 Clone 0 Private 84. Modified 91. Locked 0.
```

<table><tr><td colspan="6">KDX86&gt; !vad 80565108</td></tr><tr><td>VAD</td><td>level</td><td>start</td><td>end</td><td>commit</td><td></td></tr><tr><td>805650e8</td><td>(1)</td><td>10000</td><td>10fff</td><td>1 Private</td><td>READWRITE</td></tr><tr><td>805650c8</td><td>(2)</td><td>20000</td><td>20fff</td><td>1 Private</td><td>READWRITE</td></tr><tr><td>80565108</td><td>(0)</td><td>30000</td><td>12ffff</td><td>3 Private</td><td>READWRITE</td></tr><tr><td>80568d48</td><td>(3)</td><td>130000</td><td>130fff</td><td>1 Private</td><td>READWRITE</td></tr><tr><td>80568d28</td><td>(2)</td><td>140000</td><td>23ffff</td><td>5 Private</td><td>READWRITE</td></tr><tr><td>805688e8</td><td>(4)</td><td>240000</td><td>24ffff</td><td>0 Mapped</td><td>READWRITE</td></tr><tr><td>80568828</td><td>(3)</td><td>250000</td><td>265fff</td><td>0 Mapped</td><td>READONLY</td></tr><tr><td>805687e8</td><td>(5)</td><td>270000</td><td>293fff</td><td>0 Mapped</td><td>READONLY</td></tr><tr><td>805687a8</td><td>(4)</td><td>2a0000</td><td>2e0fff</td><td>0 Mapped</td><td>READONLY</td></tr><tr><td>80568768</td><td>(6)</td><td>2f0000</td><td>2f2fff</td><td>0 Mapped</td><td>READONLY</td></tr><tr><td>80568748</td><td>(5)</td><td>300000</td><td>30ffff</td><td>2 Private</td><td>READWRITE</td></tr><tr><td>80568728</td><td>(7)</td><td>310000</td><td>70ffff</td><td>16 Private</td><td>READWRITE</td></tr><tr><td>80568708</td><td>(6)</td><td>710000</td><td>710fff</td><td>1 Private</td><td>READWRITE</td></tr><tr><td>805f8148</td><td>(7)</td><td>720000</td><td>7e7fff</td><td>0 Mapped</td><td>EXECUTE_READ</td></tr><tr><td>805f5d68</td><td>(8)</td><td>7f0000</td><td>832fff</td><td>0 Mapped</td><td>READONLY</td></tr><tr><td>80568668</td><td>(9)</td><td>850000</td><td>b4ffff</td><td>0 Mapped</td><td>EXECUTE_READ</td></tr><tr><td>80568628</td><td>(10)</td><td>b50000</td><td>b50fff</td><td>1 Private</td><td>READWRITE</td></tr><tr><td>805685e8</td><td>(11)</td><td>b60000</td><td>b60fff</td><td>1 Private</td><td>READWRITE</td></tr><tr><td>805686a8</td><td>(12)</td><td>b70000</td><td>b8ffff</td><td>1 Private</td><td>READWRITE</td></tr><tr><td>80565c88</td><td>(13)</td><td>b90000</td><td>c8ffff</td><td>2 Private</td><td>READWRITE</td></tr><tr><td>80565b68</td><td>(14)</td><td>c90000</td><td>d8ffff</td><td>2 Private</td><td>READWRITE</td></tr><tr><td>8056bec8</td><td>(1)</td><td>1070000</td><td>1078fff</td><td>2 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>805f0808</td><td>(7)</td><td>5f810000</td><td>5f816fff</td><td>2 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>80568948</td><td>(6)</td><td>777e0000</td><td>777ecfff</td><td>2 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>805689c8</td><td>(5)</td><td>77800000</td><td>77839fff</td><td>3 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>80568988</td><td>(6)</td><td>77840000</td><td>77848fff</td><td>2 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>80568ac8</td><td>(4)</td><td>77dc0000</td><td>77dfdfff</td><td>7 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>805f18a8</td><td>(7)</td><td>77e00000</td><td>77e05fff</td><td>2 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>80568a08</td><td>(6)</td><td>77e10000</td><td>77e61fff</td><td>2 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>80568a88</td><td>(5)</td><td>77e70000</td><td>77ec3fff</td><td>2 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>80568a48</td><td>(6)</td><td>77ed0000</td><td>77efbfff</td><td>2 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>80568ca8</td><td>(3)</td><td>77f00000</td><td>77f5dfff</td><td>3 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>805f7348</td><td>(2)</td><td>77f60000</td><td>77fbbfff</td><td>5 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>80568ce8</td><td>(4)</td><td>78000000</td><td>78046fff</td><td>8 Mapped Exe</td><td>EXECUTE_WRITECOPY</td></tr><tr><td>805688a8</td><td>(5)</td><td>7f5f0000</td><td>7f7effff</td><td>0 Mapped</td><td>EXECUTE_READ</td></tr><tr><td>80565168</td><td>(3)</td><td>7ffb0000</td><td>7ffd3fff</td><td>0 Mapped</td><td>READONLY</td></tr><tr><td>80567808</td><td>(7)</td><td>7ffdc000</td><td>7ffdcfff</td><td>1 Private</td><td>EXECUTE_READWRITE</td></tr><tr><td>805f0c28</td><td>(6)</td><td>7ffdd000</td><td>7ffddfff</td><td>1 Private</td><td>EXECUTE_READWRITE</td></tr><tr><td>80565088</td><td>(5)</td><td>7ffde000</td><td>7ffdefff</td><td>1 Private</td><td>EXECUTE_READWRITE</td></tr><tr><td>80565128</td><td>(4)</td><td>7ffdf000</td><td>7ffdffff</td><td>1 Private</td><td>EXECUTE_READWRITE</td></tr><tr><td colspan="6">Total VADs: 40 average level: 6 maximum depth: 14</td></tr></table>

to fill in the PTE. If the address falls outside the range covered by the VAD, the memory manager knows that the thread did not allocate the memory before attempting to use it and therefore generates an access violation.

## Working Sets

In the last several sections, we've concentrated on the virtual view of a Windows NT process—page tables, PTEs, and virtual address space descriptors. In the remainder of this chapter, I'll explain how Windows NT keeps a subset of virtual addresses in physical memory.

As you'll recall, the term used to describe a subset of virtual pages resident in physical memory is called a working set. There are two kinds of working sets—process working sets and the system working set.

## Windows NT 5.0

NOTE The kernel extensions to support Terminal Server for Windows NT (which supports multiple independent interactive user sessions on a single Windows NT server system) add a third type of working set: the session working set. A session consists of a set of processes as well as a system working set for kernel-mode session-specific data structures allocated by the kernel-mode part of the Win32 subsystem (WIN32K.SYS).

Before examining the details of each type of working set, let's look at the overall policy for deciding which pages are brought into physical memory and how long they remain. After that, we'll explore the two types of working sets.

## Paging Policies

Virtual memory systems generally define three policies that dictate how (or when) paging is performed: a fetch policy, a placement policy, and a replacement policy.

A fetch policy determines when the pager brings a page from disk into memory. One type of fetch policy attempts to load the pages a process will need before it asks for them. Other fetch policies, called demand-paging policies, load a page into physical memory only when a page fault occurs. In a demand-paging system, a process incurs many page faults when its threads first begin executing, because the threads reference the initial set of pages they need to get going. Once this set of pages is loaded into memory, the paging activity of the process decreases.

NOTE To optimize the startup time of an image, a tool named the Working Set Tuner has been provided in the Platform SDK. This utility reorders the pages in an executable image, placing them in the order in which they are referenced during image startup and thus decreasing load time.

The Windows NT memory manager uses a demand-paging algorithm with "clustering" to load pages into memory. When a thread receives a page fault, the memory manager loads into memory the faulted page plus a small number of pages surrounding it. This strategy attempts to minimize the number of paging I/Os a thread will incur. Because programs, especially large ones, tend to execute in small regions of their address space at any given time, loading clusters of virtual pages reduces the number of disk reads. The values that determine the default page read cluster size are listed in Table 5-15. Notice that the values differ for data pages and code pages.

Table 5-15 Page Fault Clustering Values

| Memory Size | Cluster Size for Data Page | Cluster Size for Code Page |
| --- | --- | --- |
| Small | 0 | 1 |
| Medium | 1 | 2 |
| Large | 3 | 7 |

When a thread receives a page fault, the memory management system must also determine where in physical memory to put the virtual page. The set of rules it uses to do this is called a placement policy. Windows NT considers the size of CPU memory caches when choosing page frames to minimize unnecessary thrashing of the cache.

If physical memory is full when a page fault occurs, a replacement policy is used to determine which virtual page must be removed from memory to make room for the new page. Common replacement policies include least recently used (LRU) and first in, first out (FIFO). The LRU algorithm requires the virtual memory system to track when a page in memory is used. When a new page frame is required, the page that hasn't been used for the greatest amount of time is paged to disk and its frame is freed to satisfy the page fault. The FIFO algorithm is somewhat simpler; it removes the page that has been in physical memory for the greatest amount of time, regardless of how often it's been used.

Replacement policies can be further characterized as either global or local. A global replacement policy allows a page fault to be satisfied by any page frame, whether or not that frame is owned by another process. For example, a global replacement policy using the FIFO algorithm would locate the page that has been in memory the longest and would free it to satisfy a page fault; a local replacement policy would limit its search for the oldest page to the set of pages already owned by the process that incurred the page fault. Global replacement policies make processes vulnerable to the behavior of other processes—an ill-behaved application can undermine the entire operating system by inducing excessive paging activity in all processes.

On multiprocessor x86 systems and on all Alpha systems, Windows NT implements a variation of a local FIFO replacement policy. On uniprocessor x86 systems, it implements something closer to a least recently accessed policy (known as the clock algorithm, as implemented in some versions of Berkeley UNIX). It allocates a number of page frames (dynamically adjusted) to each process, called the process working set (or in the case of pagable system code and data, to the system working set). When a process working set reaches its limit and/or a working set needs to be trimmed because of demands for physical memory from other processes, the memory manager removes pages from the working set until it has determined there are enough free pages. How Windows NT determines whether there are enough pages is explained in the next section.

## Process Working Sets

Every process starts with the same default working set minimum and maximum. These values, which are listed in Table 5-16, are calculated at system initialization time and are based strictly on the size of physical memory. (For an explanation of small, medium, and large memory systems, see page 236.)

Table 5-16 Default Minimum and Maximum Working Set Sizes in Pages

| Memory Size | Default Minimum Working Set Size (in Pages) | Default Maximum Working Set Size (in Pages) |
| --- | --- | --- |
| Small | 20 | 45 |
| Medium | 30 | 145 |
| Large | 50 | 345 |

You can change these default values on a per-process basis with the Win32 SetProcessWorkingSetSize function, though you must have the “increase scheduling priority” user right to do this. The maximum working set size can’t exceed the systemwide maximum calculated at system initialization time and stored in the global variable MmMaximumWorkingSetSize. This value is set to be the number of available pages (the size of the zero, free, and standby list) at the time the computation is made minus 512 pages. However, this computed value has a fixed limit of 1984 MB for both x86 and Alpha systems or 3008 MB on an x86 system running with a 3-GB user space.

When a page fault occurs, the process's working set limits and the amount of free memory on the system are examined. If conditions permit, the memory manager allows a process to grow to its working set maximum (or beyond—the maximum can be exceeded if enough free pages are available). If the process reaches its limit and requires more pages, the memory manager removes one of the process's pages for each new page fault the process generates.

When physical memory runs low, the memory manager uses a technique called automatic working set trimming to increase the amount of free memory available in the system. The working set trimmer, a routine that runs in the context of the balance set manager (described on page 281), examines each process in memory, comparing the current size of its working set to its minimum working set value. When it finds processes using more than their minimums, it removes some pages from their working sets, making the pages available for other uses. If the amount of free memory is still too low, the memory manager continues removing pages from processes' working sets until it achieves a minimum number of free pages on the system. If since the last time a process was trimmed it has incurred more than a few page faults, it becomes exempt from trimming, the theory being that if the memory manager makes a mistake and trims pages that were being used, it won't trim any more out until the next periodic trim cycle (6 seconds later). With the Win32 SetProcessWorkingSetSize function mentioned earlier, you can also initiate working set trimming of your own process, for example, after the initialization in your application takes place.

The algorithm to determine which pages to remove from a working set is different on a single-processor x86 system than on a multiprocessor x86 system or an Alpha system. On a single-processor x86 system, the memory manager tries to remove pages that haven't been accessed recently. It does this by checking the accessed bit in the hardware PTE to see whether the page has been accessed. If the bit is clear, the page is removed from the working set. If the bit is set, the memory manager clears it and goes on to examine the next page in the working set. In this way, if the accessed bit is clear the next time the working set manager examines the page, it knows that the page hasn't been accessed since the last time it was examined. This scan for pages to remove continues through the working set list until either the number of desired pages has been removed or the scan has returned to the starting point. (The next time the working set is trimmed, the scan picks up where it left off last.)

On a multiprocessor x86 system and on all Alpha systems, the working set manager does not check the access bit; clearing it would require invalidating TLB entries on other processors, which would result in unnecessary TLB cache misses by threads in the same process that might be running on other processors. Thus, on a multiprocessor system, pages are removed from the working set without regard to the state of the accessed bit.

## Windows NT 5.0

NOTE The algorithm for working set trimming is being improved in Windows NT 5.0 to be more intelligent when deciding which pages to remove from a working set.

As a process incurs page faults, if enough memory is available, the memory manager expands the working set. If memory is tight, the memory manager decides whether or not to expand the working set, depending on the process's page fault rate. If, however, the process incurs no page faults for a period of time, either the code the process's threads are executing fits comfortably within the process's minimum working set or none of the process's threads are executing.

![](images/page_305_image_4.webp)

## EXPERIMENT: Viewing Process Working Set Sizes

You can use Performance Monitor to examine process working set sizes by looking at the following performance counters:

| Counter | Description |
| --- | --- |
| Process: Working Set | Current size of the selected process's working set in bytes |
| Process: Working Set Peak | Peak size of the selected process's working set in bytes |
| Process: Page Faults/Sec | Number of page faults for the process that occur each second |

Several other process viewer utilities (such as Task Manager, Pview, Pviewer, and so on) also display the process working set size.

You can also get the total of all the process working sets by selecting \_Total process in the instance box in Performance Monitor. This process isn't real—it's simply a total of the process-specific counters for all processes currently running on the system. The total you see is misleading, however, because the size of each individual process working set includes pages being shared by other processes. Thus, if two or more processes share a page, the page is counted in each process's working set.

## Balance Set Manager and Swapper

Working set expansion and trimming take place in the context of a system thread called the balance set manager (routine KeBalanceSetManager). The balance set manager is created during system initialization. Although the balance set manager is technically part of the kernel, it calls the memory manager's working set manager to perform working set analysis and adjustment.

The balance set manager waits on two different event objects: an event that is signaled when a periodic timer set to fire once per second expires and an internal working set manager event that the memory manager signals at various points when it determines that working sets need to be adjusted. For example, if the system is experiencing a high page fault rate or the free list is too small, the working set manager wakes up the balance set manager so that it will call the memory manager to begin trimming working sets. When memory is more plentiful, the working set manager will permit faulting processes to gradually increase the size of their working sets by faulting pages back into memory, but the working sets will grow only as needed.

When the balance set manager wakes up as the result of its 1-second timer expiring, it takes the following four steps:

1. Every fourth time the balance set manager wakes up because its 1-second timer has expired, it signals an event that wakes up another system thread called the swapper (routine KeSwapProcessOrStack).

2. It then checks the look-aside lists and adjusts their depths if necessary (to improve access time).

3. It looks for threads that might warrant having their priority boosted because they are CPU starved. (See the section "Priority Boosts for CPU Starvation" in Chapter 4 on page 210)

4. Call the memory manager's working set manager. (The working set manager has its own internal counters that regulate when to perform working set trimming and how aggressively to trim.)

The swapper is also awakened by the scheduling code in the kernel if a thread that needs to run has its kernel stack swapped out or if the process that contains the thread has its working set swapped out. The swapper looks for threads that have been in a wait state for a specified amount of time (3 seconds on small memory systems, 7 seconds on medium or large memory systems). If it finds one, it marks the thread's kernel stack to be swapped out to the paging file so as to reclaim its physical memory, operating on the principle that, if a thread's been waiting that long, it's going to be waiting even longer. When the last thread in a process has its kernel stack removed from memory, the process working set is marked to be entirely outswapped. That is why, for example, processes that have been idle for a long time (such as WinLogon is after you log on) can have a zero working set size.

Some of the system variables that affect working set expansion and trimming are listed in Table 5-17. The values of these variables are fixed, and you can't change them without using the kernel debugger or writing a device driver.

Table 5-17 Working Set-Related System Control Variables

| Variable | Value | Description |
| --- | --- | --- |
| MmWorkingSetSize-Increment | 6 | The number of pages to add to a working set if there are sufficient available pages and the working set is below its maximum. |
| MmWorkingSetSize-Expansion | 20 | The number of pages by which to expand the maximum working set if it is at its maximum and there are sufficient available pages. |
| MmWsExpand-Threshold | 90 | The number of pages that must be available to expand the working set above its maximum. |
| MmPagesAboveWs-Threshold | 37 | If memory is getting short and MmPagesAboveWsMinimum-is above this value, trim working sets. |
| MmWsAdjustThreshold | 45 | The number of pages required to be freed by working set reduction before working set reduction is attempted. |
| MmWsTrimReduction-Goal | 29 | The total number of pages to reduce by working set trimming. |

## System Working Set

Just as processes have working sets, the pagable code and data in the operating system are managed by a single system working set. Five different kinds of pages can reside in the system working set:

■ System cache pages

■ Paged pool

■ Pagable code in NTOSKRNL.EXE

\- Pagable code in device drivers

■ System mapped views (sections mapped at 0xA0000000, such as WIN32K.SYS)

You can examine the size of the system working set or the size of the five components that contribute to it with the performance counters or system variables shown in Table 5-18. Keep in mind that the performance counter values are in bytes whereas the system variables are measured in terms of pages.

Table 5-18 System Working Set Performance Counters

| Performance Counter (in Bytes) | System Variable (in Pages) | Description |
| --- | --- | --- |
| Memory: Cache Bytes* | MmSystemCacheWs- .WorkingSetSize | Total size of system working set (including the cache, paged pool, pagable NTOSKRNL and driver code, and system mapped views); this is not the size of the system cache alone, even though the name implies that it is. |
| Memory: Cache Bytes Peak | MmSystemCacheWs.Peak | Peak system working set size. |
| Memory: System Cache Resident Bytes | MmSystemCachePage | Physical memory consumed by the system cache. |
| Memory: System Code Resident Bytes | MmSystemCodePage | Physical memory consumed by pagable code in NTOSKRNL.EXE. |
| Memory: System Driver Resident Bytes | MmSystemDriverPage | Physical memory consumed by pagable device driver code. |
| Memory: Paged Pool Resident Bytes | MmPagedPoolPage | Physical memory consumed by paged pool. |

\* Internally, this working set is called the system cache working set, even though the system cache is just one of four different components in it. Thus, several utilities think they are displaying the size of file cache when they are displaying the total size of the system working set.

You can also examine the paging activity in the system working set by examining the Memory: Cache Faults/Sec performance counter, which describes page faults that occur in the system working set (both hard and soft). The system variable that contains the value for this counter is MmSystemCache-Ws.PageFaultCount.

The minimum and maximum system working set size is computed at system initialization time based on the amount of physical memory on the machine and whether the system is running Windows NT Workstation or Windows NT Server. The initial values, which are listed in Table 5-19, are chosen based on system memory size.

Table 5-19 Minimum and Maximum Size of System Working Set

| Memory Size | System Working Set Minimum (in Pages) | System Working Set Maximum (in Pages) |
| --- | --- | --- |
| Small | 388 | 500 |
| Medium | 688 | 1150 |
| Large | 1188 | 2050 |

These numbers are further altered if the registry field HKLM\System...\Control\Session Manager\Memory Management\LargeSystemCache is set to 1 (the default is 0) and the number of available pages (MmAvailablePages, as described on page 298) is greater than 350 plus 6 MB (a total of 1886 pages on x86 systems and 1118 pages on Alpha systems). In this case, the system working set maximum is set to available pages minus 4 MB. If this value is greater than the maximum working set size supported by Windows NT (1984 MB for normal x86 and Alpha systems or 3008 MB on an x86 system running with a 3-GB user space), the system working set maximum is reduced to that maximum value minus 5 pages.

Windows NT then checks to see whether the new system working set maximum is greater than the virtual size of the system cache—if it is, the working set is reduced to the virtual size of the system cache. In other words, the system working set could potentially expand to use all of the virtual memory reserved for the system cache. (See Chapter 8 for more information about the virtual size of the system cache.)

Finally, a check is made to determine whether the difference between the system working set minimum and maximum is less than 500 pages. If it is, the working set minimum is reduced to the working set maximum minus 500 pages.

The final calculated working set minimum and maximum are then stored in the system variables shown in Table 5-20. (These variables are not available through any performance counter.)

Table 5-20 System Variables That Store Working Set Minimums or Maximums

| Variable | Type | Description |
| --- | --- | --- |
| MmSystemCacheWsMinimum or MmSystemCacheWs.MinimumWorkingSetSize | ULONG | Minimum working set size |
| MmSystemCacheWsMaximum or MmSystemCacheWs.MaximumWorkingSetSize | ULONG | Maximum working set size |

## Page Frame Database

Whereas working sets describe the resident pages owned by a process or the system, the page frame database describes the state of each page in physical memory. Pages are in one of eight states, as shown in Table 5-21.

Table 5-21 Page States

| Status | Description |
| --- | --- |
| Active (also called valid) | The page is part of a working set (either a process working set or the system working set), and a valid PTE points to it. |
| Transition | A temporary state for a page that is not owned by a working set and is not on any paging list. A page is in this state when an I/O is in progress to the page. The PTE is encoded so that collided page faults can be recognized and handled properly. |
| Standby | The page previously belonged to a working set but was removed. The page was not modified since it was last made resident. The PTE still refers to the physical page but is marked invalid and in transition. |
| Modified | The page previously belonged to a working set but was removed. However, the page was modified while it was in use and its contents haven't yet been written to disk. The PTE still refers to the physical page but is marked invalid and in transition. |
| Modified no write | Same as a modified page, except that it has been marked so that the memory manager's modified page writer won't write it to disk. The cache manager marks pages as modified no write at the request of file system drivers. NTFS uses this for pages containing file system metadata so that it can first ensure transaction log entries are flushed to disk before the pages they are protecting are written to disk. (NTFS transaction logging is explained in Chapter 9.) |
| Free | The page is free but has dirty data in it. (Dirty pages can't be given as a user page to a user process without being initialized with zeros.) |
| Zeroed | The page is free and has been initialized with zeros by the zero page thread. |
| Bad | The page has generated parity or other hardware errors and can't be used. |

The PFN database consists of an array of structures numbered from 0 through the number of physical pages of memory on the system (minus 1). The page frame database and its relationship to page tables are shown in Figure 5-16. As this figure shows, valid PTEs point to entries in the page frame database, and the page frame database entries (for nonprototype PFNs) point back to the page table that is using them. For prototype PFNs, they point back to the prototype PTE.

![](images/page_311_image_1.webp)

Figure 5-16

Page tables and the page frame database

Of the page states listed in Table 5-21 on page 285, six are organized into linked lists so that the memory manager can quickly locate pages of a specific type. (Active/valid pages and transition pages aren't in any systemwide page list.) Figure 5-17 shows an example of how these entries are linked together.

![](images/page_312_image_2.webp)

Figure 5-17

Page lists in the PFN database

![](images/page_313_image_1.webp)

## EXPERIMENT: Accounting for Physical Memory

With the Windows NT Resource Kit tools and Performance Monitor, you can come close to accounting for all of physical memory. To add up the memory on your machine, run Performance Monitor and add the following counters:

■ Total process working set size To add this counter, select the Process: Working Set Size counter for the \_Total process. Remember that the process working set size is larger than the actual total process memory utilization since shared pages are counted in each process working set.

■ Total system working set size To add this counter, select Memory: Cache Bytes. As you'll see, this counter is more than just the cache size—it includes three other components, all of which comprise the system working set.

■ Size of nonpaged pool Add this counter by selecting Memory: Pool Nonpaged Bytes.

■ Size of the free, zero, and standby lists Specify the sizes of these lists by selecting Memory: Available Bytes.

Your graph now contains a representation of all of physical memory except for two components:

■ Nonpaged operating system and driver code

■ The modified and modified no write paging lists

Although there is no way to get the exact size of the nonpaged operating system and driver code, you can obtain an estimate by totaling the first two columns of the loaded kernel-mode module list from the Drivers or Pstat utility and then subtracting the size of WIN32K.SYS. (The image sections in WIN32K.SYS are marked nonpaged, but the loader has special case code that marks them all as pagable.) A sample of the output from the Drivers utility is shown at the top of the next page. (Pstat's output is similar but includes the address of the loaded module in system space.) In this example, the total nonpaged system code and data is 2,453,536 (code) + 218,656 (data) - 1,162,624 (WIN32K.SYS code) - 40,064 (WIN32K.SYS data) = 1,469,504 bytes, or about 1.5 MB.

<table><tr><td>ModuleName</td><td>Code</td><td>Data</td><td>Bss</td><td>Paged</td><td>Init</td><td colspan="4">LinkDate</td></tr><tr><td>ntoskrnl.exe</td><td>282816</td><td>42112</td><td>0</td><td>435392</td><td>84352</td><td>Sat</td><td>May 10</td><td>21:11:27</td><td>1997</td></tr><tr><td>hal.dll</td><td>24992</td><td>4224</td><td>0</td><td>9920</td><td>21120</td><td>Mon</td><td>Mar 10</td><td>13:40:06</td><td>1997</td></tr><tr><td>atapi.sys</td><td>20736</td><td>1088</td><td>0</td><td>0</td><td>768</td><td>Thu</td><td>Apr 10</td><td>12:06:59</td><td>1997</td></tr><tr><td>SCSIPORT.SYS</td><td>9824</td><td>32</td><td>0</td><td>15552</td><td>2208</td><td>Mon</td><td>Mar 10</td><td>13:42:27</td><td>1997</td></tr><tr><td>cpq32fs2.sys</td><td>62080</td><td>288</td><td>0</td><td>0</td><td>640</td><td>Mon</td><td>Aug 12</td><td>23:19:00</td><td>1996</td></tr><tr><td>Disk.sys</td><td>3328</td><td>0</td><td>0</td><td>7072</td><td>1600</td><td>Thu</td><td>Apr 24</td><td>19:27:46</td><td>1997</td></tr><tr><td>CLASS2.SYS</td><td>7040</td><td>0</td><td>0</td><td>1632</td><td>1152</td><td>Thu</td><td>Apr 24</td><td>19:23:43</td><td>1997</td></tr><tr><td>Ntfs.sys</td><td>68160</td><td>5408</td><td>0</td><td>269632</td><td>8704</td><td>Thu</td><td>Apr 17</td><td>19:02:31</td><td>1997</td></tr><tr><td>Floppy.SYS</td><td>1088</td><td>672</td><td>0</td><td>7968</td><td>6112</td><td>Tue</td><td>Jul 16</td><td>21:31:09</td><td>1996</td></tr><tr><td>Cdrom.SYS</td><td>12608</td><td>32</td><td>0</td><td>3072</td><td>3104</td><td>Tue</td><td>Jul 16</td><td>21:31:29</td><td>1996</td></tr><tr><td>Fs_Rec.SYS</td><td>64</td><td>0</td><td>0</td><td>2912</td><td>1152</td><td>Mon</td><td>Mar 10</td><td>13:51:19</td><td>1997</td></tr><tr><td>Null.SYS</td><td>0</td><td>0</td><td>0</td><td>288</td><td>416</td><td>Tue</td><td>Jul 16</td><td>21:31:21</td><td>1996</td></tr><tr><td>KSecDD.SYS</td><td>1280</td><td>224</td><td>0</td><td>3456</td><td>1024</td><td>Wed</td><td>Jul 17</td><td>17:34:19</td><td>1996</td></tr><tr><td>Beep.SYS</td><td>1184</td><td>0</td><td>0</td><td>0</td><td>704</td><td>Wed</td><td>Apr 23</td><td>12:19:43</td><td>1997</td></tr><tr><td>auddrive.SYS</td><td>15296</td><td>320</td><td>0</td><td>17632</td><td>11008</td><td>Wed</td><td>Sep 04</td><td>14:09:02</td><td>1996</td></tr><tr><td>i8042prt.sys</td><td>10784</td><td>32</td><td>0</td><td>0</td><td>10976</td><td>Mon</td><td>Apr 21</td><td>13:03:54</td><td>1997</td></tr><tr><td>mouclass.sys</td><td>1984</td><td>0</td><td>0</td><td>0</td><td>3968</td><td>Mon</td><td>Mar 10</td><td>13:43:11</td><td>1997</td></tr><tr><td>kbdclass.sys</td><td>1952</td><td>0</td><td>0</td><td>0</td><td>3840</td><td>Tue</td><td>Jul 16</td><td>21:31:16</td><td>1996</td></tr><tr><td>VIDEOPRT.SYS</td><td>2080</td><td>128</td><td>0</td><td>11296</td><td>2752</td><td>Mon</td><td>Mar 10</td><td>13:41:37</td><td>1997</td></tr><tr><td>mga64.sys</td><td>1920</td><td>68768</td><td>0</td><td>30112</td><td>6880</td><td>Tue</td><td>Aug 27</td><td>06:26:50</td><td>1996</td></tr><tr><td>vga.sys</td><td>128</td><td>32</td><td>0</td><td>10784</td><td>832</td><td>Tue</td><td>Jul 16</td><td>21:30:37</td><td>1996</td></tr><tr><td>Msfs.SYS</td><td>864</td><td>32</td><td>0</td><td>15328</td><td>1664</td><td>Mon</td><td>Mar 10</td><td>13:45:01</td><td>1997</td></tr><tr><td>Npfs.SYS</td><td>6560</td><td>192</td><td>0</td><td>22624</td><td>3200</td><td>Mon</td><td>Mar 10</td><td>13:44:48</td><td>1997</td></tr><tr><td>NDIS.SYS</td><td>11744</td><td>704</td><td>0</td><td>96768</td><td>4640</td><td>Thu</td><td>Apr 17</td><td>19:19:45</td><td>1997</td></tr><tr><td>SYSMGMT.SYS</td><td>66784</td><td>352</td><td>0</td><td>32</td><td>46528</td><td>Wed</td><td>Sep 18</td><td>23:19:00</td><td>1996</td></tr><tr><td>win32k.sys</td><td>1162624</td><td>40064</td><td>0</td><td>0</td><td>6400</td><td>Fri</td><td>Apr 25</td><td>18:17:32</td><td>1997</td></tr><tr><td>NTDLL.DLL</td><td>237568</td><td>20480</td><td>0</td><td>0</td><td>0</td><td>Fri</td><td>Apr 11</td><td>13:38:50</td><td>1997</td></tr></table>

```txt
Total 2453536 218656 0 1568032 311264
```

The size of the individual paging lists is available only from the kernel debugger !memusage command. The following excerpt is from the output from this command:

```txt
KDX86> !memusage
loading PFN database...........................
    Zeroed:     645 (  2580 kb)
    Free:      4 (   16 kb)
    Standby:   2185 (  8740 kb)
    Modified:    590 (  2360 kb)
ModifiedNoWrite:     0 (   0 kb)
Active/Valid:   6815 ( 27260 kb)
Transition:      0 (   0 kb)
Unknown:     0 (   0 kb)
TOTAL:   10239 ( 40956 kb)
```

The last figure you need to complete this exercise of accounting for all of physical memory is the size of the modified and modified no write lists, which in this case comes out to approximately 2.3 MB (2360 KB).

In the next section, you'll find out how these lists are used to satisfy page faults and how pages move to and from the various lists.

## Page List Dynamics

Figure 5-18 shows a state diagram for page frame transitions. For simplicity, the modified no write list is not shown.

![](images/page_315_image_4.webp)

Figure 5-18

State diagram for page frames

## Page frames move between the paging lists in the following ways:

When the memory manager needs a zero-initialized page to service a demand-zero page fault (a reference to a page that is defined to be all zeros, or to a user-mode committed private page that has never been accessed), it first attempts to get one from the zero page list; if the list is empty, it gets one from the free page list and zeros the page. If the free list is empty, it goes to the standby list and zeros that page.

One reason zero-initialized pages are required is to meet C2 security requirements. C2 specifies that user-mode processes must be given initialized page frames to prevent them from reading a previous process's memory contents. Therefore, the memory manager gives user-mode processes zeroed page frames unless the page is being read in from a mapped file. If that's the case, the memory manager uses nonzeroed page frames, initializing them with the data off the disk.

The zero page list is populated from the free list by a system thread called the zero page thread (thread 0 in the System process). It waits on an event object to signal it to go to work. When the free list has eight or more pages, this event is signaled. However, the zero page thread will run only if all other threads are not running, because the zero page thread runs at priority 0 and the lowest priority that a user thread can be set to is 1.

When the memory manager doesn't require a zero-initialized page, it goes first to the free list; if that is empty, it goes to the zeroed list. If the zeroed list is empty, it goes to the standby list. Before the memory manager can use a page frame from the standby or modified list, it must first backtrack and remove the reference from the invalid PTE (or prototype PTE) that still points to the page frame. Since entries in the page frame database contain pointers back to the previous user's page table (or to a prototype PTE for shared pages), it can quickly find the PTE and make the appropriate change.

When a process has to give up a page out of its working set (either because it referenced a new page and its working set was full, its working set was trimmed by the memory manager, or the process exits), the page goes to the standby list if the page was clean (not modified) or to the modified list if the page was modified while it was resident.

![](images/page_317_image_1.webp)

## EXPERIMENT: Viewing Page Fault Behavior

With the PFMON tool in the Windows NT Resource Kit, you can watch page fault behavior as it occurs. Soft faults refer to a page fault satisfied from one of the transition lists. Hard faults can be either a disk-read or a demand-zero fault. The following example is a portion of output you'll see if you start Microsoft Notepad with Pfmon and then exit. Be sure to notice the summary of page fault activity at the end.

```txt
C:\> pfmon notepad
SOFT: KiUserApcDispatcher : KiUserApcDispatcher
SOFT: LdrInitializeThunk : LdrInitializeThunk
SOFT: 0x77f61016 : : 0x77f61016
SOFT: 0x77f6105b : : fltused+0xe00
HARD: 0x77f6105b : : fltused+0xe00
SOFT: LdrQueryImageFileExecutionOptions : LdrQueryImageFileExecutionOptions
SOFT: RtlAppendUnicodeToString : RtlAppendUnicodeToString
SOFT: RtlInitUnicodeString : RtlInitUnicodeString

:
:
    notepad.dbg Caused      8 faults had     17 Soft     3 Hard faulted VA's
        ntdll.dbg Caused   183 faults had     48 Soft     5 Hard faulted VA's
    comdlg32.dbg Caused      7 faults had     12 Soft     5 Hard faulted VA's
    kernel32.dbg Caused      53 faults had     45 Soft     3 Hard faulted VA's
        user32.dbg Caused      56 faults had     53 Soft     2 Hard faulted VA's
            gdi32.dbg Caused      22 faults had     19 Soft     2 Hard faulted VA's
    advapi32.dbg Caused      12 faults had     21 Soft     3 Hard faulted VA's
        rpcrt4.dbg Caused      3 faults had     11 Soft     2 Hard faulted VA's
    shell32.dbg Caused      10 faults had     22 Soft     4 Hard faulted VA's
    comctl32.dbg Caused      5 faults had     12 Soft     2 Hard faulted VA's
```

When the modified list gets too big, or if the size of the zeroed and standby lists falls below a minimum threshold (as indicated by the kernel variable Mm-MinimumFreePages, which is computed at system boot time), a system thread called the modified page writer is awakened to write pages back to disk and move the pages to the standby list.

## Modified Page Writer

The modified page writer is responsible for limiting the size of the modified page list by writing pages to their backing store locations when the list becomes too big. It consists of two system threads: one to write out modified pages (MiModifiedPageWriter) to the paging file and a second one to write modified pages to mapped files (MiMappedPageWriter). Two threads are required to avoid creating a deadlock, which would occur if the writing of mapped file pages caused a page fault that in turn required a free page when no free pages were available (thus requiring the modified page writer to create more free pages). By having the modified page writer perform mapped file paging I/Os from a second system thread, that thread can wait without blocking regular page file I/O.

Both threads run at priority 17 and, after initialization, wait on separate event objects to trigger their operation. The modified page writer event is set when the number of modified pages exceeds the maximum value computed at system initialization (MmModifiedPageMaximum). It is also set by the working set management code when the number of available pages (MmAvailablePages) goes below MmMinimumFreePages.

Table 5-22 shows the number of pages that trigger the waking of the modified page writer to reduce the size of the modified list and how many pages it leaves on the list. As with other memory management variables, this value is computed at system boot time and depends on the amount of physical memory.

Table 5-22 Modified Page Writer Values

| Memory Size | Modified Page Threshold | Retain Modified Pages |
| --- | --- | --- |
| Small | 100 | 40 |
| Medium | 150 | 80 |
| Large | 300 | 150 |
| >33 MB(special case) | 400 | 800 |

When invoked, the modified page writer attempts to write as many pages as possible to the backing store with a single I/O request. It accomplishes this by examining the original PTE field of the PFN database elements for pages on the modified page list to locate pages in contiguous locations in the backing store. Once a list is created, the pages are removed from the modified list, an I/O request is issued, and at successful completion of the I/O request, the pages are placed at the tail of the standby list.

Pages that are in the process of being written can be referenced to disk. When this happens, the reference count and the share count in the PFN entry that represents the physical page are incremented to indicate that the page is being used by another process. When the I/O operation completes, the modified page writer notices that the share count is no longer 0 and doesn't place the page on the standby list.

## PFN Data Structures

Although PFN entries are of fixed length, they can be in several different states, depending on the state of the page. Thus, individual fields have different meanings depending on the state. The states of a PFN entry are shown in Figure 5-19.

<table><tr><td colspan="3">Working set index</td></tr><tr><td colspan="3">PTE address</td></tr><tr><td colspan="3">Share count</td></tr><tr><td>Reference count</td><td>Type</td><td>Flags</td></tr><tr><td colspan="3">Original PTE contents</td></tr><tr><td colspan="3">PFN of PTE</td></tr></table>

PFN for a page in a working set

<table><tr><td colspan="3">Forward link</td></tr><tr><td colspan="3">PTE address</td></tr><tr><td colspan="3">Backward link</td></tr><tr><td>Reference count</td><td>Type</td><td>Flags</td></tr><tr><td colspan="3">Original PTE contents</td></tr><tr><td colspan="3">PFN of PTE</td></tr></table>

PFN for a page on the standby or the modified list

<table><tr><td colspan="3">Forward link</td></tr><tr><td colspan="3">PTE address</td></tr><tr><td colspan="3">Backward link</td></tr><tr><td>Reference count</td><td>Type</td><td>Flags</td></tr><tr><td colspan="3">Color chain PFN number</td></tr><tr><td colspan="3">PFN of PTE</td></tr></table>

PFN for a page on the zero or free list

<table><tr><td colspan="3">Event address</td></tr><tr><td colspan="3">PTE address</td></tr><tr><td colspan="3">Share count</td></tr><tr><td>Reference count</td><td>Type</td><td>Flags</td></tr><tr><td colspan="3">Original PTE contents</td></tr><tr><td colspan="3">PFN of PTE</td></tr></table>

PFN for a page with a I/O in progress

Figure 5-19

States of PFN entries

Several fields are the same for several of the PFN types, but others are specific to a given type of PFN. The following fields appear in more than one PFN type:

■ PTE address Virtual address of the PTE that points to this page.

■ Reference count The number of references to this page. The reference count is incremented when a page is first added to a working set and/or when the page is locked in memory for I/O (for example, by a device driver). The reference count is decremented when the share count becomes 0 or when pages are unlocked from memory. When the reference count becomes 0, the page is no longer owned by a working set, and depending on its status, the PFN entry that describes the page is updated to add the page to the free, standby, or modified list.

■ Type The type of page represented by this PFN (active/valid, transition, standby, modified, modified no write, free, zeroed, bad, and transition).

\- Flags The information contained in the flags field is shown in Table 5-23 on the following page.

■ Original PTE contents All PFN entries contain the original contents of the PTE that pointed to the page (which could be a prototype PTE). Saving the contents of the PTE allows it to be restored when the physical page is no longer resident.

■ PFN of PTE Physical page number of the page table page containing the PTE that points to this page.

The remaining fields are specific to the type of PFN. For example, the first PFN in Figure 5-19 represents a page that is active and part of a working set. The share count field represents the number of PTEs that refer to this page. (Pages marked read-only or copy-on-write can be shared by multiple processes.) For page table pages, this field is the number of valid PTEs in the page table. As long as the share count is greater than 0, the page is not eligible for removal from memory.

The working set index field is an index into the process (or system) working set list where the virtual address that maps this physical page resides. If the page is a private page, the working set index field refers directly to the entry in the working set list, since the page is mapped only at a single virtual address. In the case of a shared page, the working set index is a hint that is guaranteed to be correct only for the first process that made the page valid. (Other processes will try to use the same index where possible.) The process that initially sets this field is guaranteed to refer to the proper index and doesn't need to add a working set list hash entry referenced by the virtual address into its working set hash tree. This guarantee reduces the size of the working set hash tree and makes searches faster for these particular direct entries.

The second PFN in Figure 5-19 is for a page on either the standby or the modified list. In this case, the forward and backward link fields link the elements of the list together within the list. This linking allows pages to be easily manipulated to satisfy page faults. When a page is on one of the lists, the share count is by definition 0 (since the page is not in use by any working set) and therefore can be overlaid with the backward link. However, the reference count might not be 0, since an I/O could be in progress for this page (for example, when the page is being written to disk).

Table 5-23 Flags Within PFN Entries

| Flag | Meaning |
| --- | --- |
| Modified state | Indicates whether the page was modified. (If the page is modified, its contents must be saved to disk before removing it from memory.) |
| Prototype PTE | Indicates that the PTE referenced by the PFN entry is a prototype PTE. (For example, this page is sharable.) |
| Parity error | Indicates that the physical page contains parity or error correction control errors. |
| Read in progress | Indicates that an in-page operation is in progress for the page. The first DWORD contains the address of the event object that will be signaled when the I/O is complete; also used to indicate the first PFN for nonpaged pool allocations. |
| Write in progress | Indicates that a page write operation is in progress. The first DWORD contains the address of the event object that will be signaled when the I/O is complete; also used to indicate the last PFN for nonpaged pool allocations. |
| Start of nonpaged pool | For nonpaged pool pages, indicates that this is the first PFN for a given nonpaged pool allocation. |
| End of nonpaged pool | For nonpaged pool pages, indicates that this is the last PFN for a given nonpaged pool allocation. |
| In-page error | Indicates that an I/O error occurred during the in-page operation on this page. (In this case, the first field in the PFN contains the error code.) |

The third PFN in Figure 5-19 on page 294 is for a page on the free or zeroed list. Besides being linked together within the two lists, these PFN entries use an additional field to link physical pages by “color,” their location in the processor memory cache. Windows NT attempts to minimize unnecessary thrashing of CPU memory caches by mapping virtually contiguous pages to pages that are physically contiguous in the cache. It achieves this optimization by avoiding using the same cache entry for two different pages wherever possible. For processors with direct mapped caches, optimally using the hardware’s capabilities can result in a significant performance advantage.

The fourth PFN in Figure 5-19 on page 294 is for a page that has an I/O in progress (for example, a page read). While the I/O is in progress, the first field points to an event object that will be signaled when the I/O completes. If an in-page error occurs, this field contains the Windows NT error status code representing the I/O error. This PFN type is used to resolve collided page faults.

![](images/page_322_image_2.webp)

## EXPERIMENT: Viewing PFN Entries

You can examine individual PFN entries with the kernel debugger !pfn command. You first need to supply the PFN as an argument. (For example, !pfn 0 shows the first entry, !pfn 1 shows the second, and so on.) In the following example, the PTE for virtual address 0x50000 is displayed, followed by the PFN that contains the page directory and then the actual page:

```txt
KDx86> !pte 50000
00050000 - PDE at C0300000 PTE at C0000140
contains 00700067 contains 00DAA047
pfn 00700 --DA--UWV pfn 00DAA --D---UWV

KDx86> !pfn 700
    PFN address 827CD800
    flink 00000004 blink /
share count 00000010 pteaddress C0300000
    reference count 0001 color 0
    restore pte 00000080 containing page 00030 Active M
Modified

KDx86> !pfn daa
    PFN address 827D77F0
    flink 00000077 blink /
share count 00000001 pteaddress C0000140
    reference count 0001 color 0
    restore pte 00000080 containing page 00700 Active M
Modified
```

In addition to the PFN database, the system variables in Table 5-24 describe the overall state of physical memory.

Table 5-24 System Variables That Describe Physical Memory

| Variable | Description |
| --- | --- |
| MmNumberofPhysicalPages | Total number of physical pages available on the system |
| MmAvailablePages | Total number of available pages on the system—the sum of the pages on the zeroed, free, and standby lists |
| MmResidentAvailablePages | Total number of physical pages that would be available if every process were at its minimum working set size |

## Section Objects

As you'll remember from the section on shared memory earlier in the chapter, the section object, which the Win32 subsystem calls a file-mapping object, represents a block of memory that two or more processes can share. A section object can be mapped to the paging file or to another file on disk.

The executive uses sections to load executable images into memory, and the cache manager uses them to access data in a cached file. (See Chapter 8 for more information on how the cache manager uses section objects.) You can also use section objects to map a file into a process address space. The file can then be accessed as a large array by mapping different views of the section object and reading or writing to memory rather than to the file (an activity called mapped file I/O). When the program accesses an invalid page (one not in physical memory), a page fault occurs and the memory manager automatically brings the page into memory from the mapped file. If the application modifies the page, the memory manager writes the changes back to the file during its normal paging operations (or the application can flush a view using the Win32 FlushViewOfFile function).

Section objects, like other objects, are allocated and deallocated by the object manager. The object manager creates and initializes an object header, which it uses to manage the objects; the memory manager defines the body of the section object. The memory manager also implements services that user-mode threads can call to retrieve and change the attributes stored in the body of section objects. The structure of a section object is shown in Figure 5-20.

![](images/page_324_image_1.webp)

Figure 5-20 A section object

Table 5-25 summarizes the unique attributes stored in section objects.

Table 5-25 Section Object Body Attributes

| Attribute | Purpose |
| --- | --- |
| Maximum size | The largest size to which the section can grow in bytes; if mapping a file, the maximum size is the size of the file. |
| Page protection | Page-based memory protection assigned to all pages in the section when it is created. |
| Paging file/Mapped file | Indicates whether the section is created empty (backed by the paging file) or loaded with a file (backed by the mapped file). |
| Based/Not based | Indicates whether a section is a based section, which must appear at the same virtual address for all processes sharing it, or a nonbased section, which can appear at different virtual addresses for different processes. |

![](images/page_325_image_1.webp)

## EXPERIMENT: Viewing Section Objects

With the Object Viewer (WINOBJ.EXE in the Platform SDK), you can see the list of sections that have global names. As explained in Chapter 3, these names are stored in the object manager directory\BaseNamed-Objects.

With the Windows NT Resource Kit OH (Open Handles) tool, you can list the open handles to section objects. The following command displays all open handles to objects of type section, whether or not they have names. (A section must have a name only if other processes need to open it by name.)

<table><tr><td colspan="3">c:\&gt; oh -t section -a</td></tr><tr><td>2 System</td><td>Section</td><td>012c</td></tr><tr><td>23 smss.exe</td><td>Section</td><td>0004</td></tr><tr><td>23 smss.exe</td><td>Section</td><td>0020</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>0004</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>001c \NLS\NIsSectionLocale</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>0020 \NLS\NIsSectionUnicode</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>0030</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>0038 \NLS\NIsSectionUnicode</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>003c \NLS\NIsSectionLocale</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>0044 \NLS\NIsSectionCType</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>004c \NLS\NIsSectionCType</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>0050</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>0054 \NLS\NIsSectionSortkey</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>005c \NLS\NIsSectionSortkey</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>0064 \NLS\NIsSectionSortTbls</td></tr><tr><td>31 csrss.exe</td><td>Section</td><td>006c \NLS\NIsSectionSortTbls</td></tr><tr><td>37 WINLOGON.EXE</td><td>Section</td><td>0004</td></tr><tr><td>37 WINLOGON.EXE</td><td>Section</td><td>0018</td></tr><tr><td>43 SERVICES.EXE</td><td>Section</td><td>0004</td></tr><tr><td>43 SERVICES.EXE</td><td>Section</td><td>0030</td></tr><tr><td>43 SERVICES.EXE</td><td>Section</td><td>0100</td></tr><tr><td>43 SERVICES.EXE</td><td>Section</td><td>011c</td></tr><tr><td>43 SERVICES.EXE</td><td>Section</td><td>0138</td></tr><tr><td>46 LSASS.EXE</td><td>Section</td><td>0004</td></tr><tr><td>46 LSASS.EXE</td><td>Section</td><td>0028</td></tr></table>

The data structures maintained by the memory manager that describe mapped sections are shown in Figure 5-21. These structures ensure that data read from mapped files is consistent, regardless of the type of access (open file, mapped file, and so on).

![](images/page_326_image_2.webp)

Figure 5-21 Internal section structures

For each open file (represented by a file object), there is a single section object pointers structure. (This structure is also discussed in Chapter 8). This structure is the key to maintaining data consistency for all types of file access as well as to providing caching for files. The section object pointers structure points to one or two control areas. One control area is used to map the file when it is accessed as a data file, and one is used to map the file when it is run as an executable image. A control area in turn points to subsection structures that describe the mapping information for each section of the file (read-only, read-write, copy-on-write, and so on). The control area also points to a segment structure allocated in paged pool that contains the prototype PTEs used to map to the actual pages mapped by the section object. As described earlier in the chapter, process page tables point to these prototype PTEs, which in turn map the pages being referenced.

Although Windows NT ensures that any process that accesses (reads or writes) a file will always see the same, consistent data, there is one case in which two copies of pages of a file can reside in physical memory (but even in this case, all accessors get the latest copy and data consistency is maintained). This can happen when an image file has been accessed as a data file (having been read or written) and then run as an executable image (for example, when an image is linked and then run—the Linker had the file open for data access, and then when the image was run, the image loader mapped it as an executable). Internally, the following actions occur:

1. When the image file is created, a data control area is created to represent the data pages in the image file being read or written.

2. When the image is run and the section object is created to map the image as an executable, the memory manager finds that the section object pointers for the image file point to a data control area and flushes the section. This step is necessary to ensure that any modified pages have been written to disk before accessing the image through the image control area.

3. The memory manager then creates a control area for the image file.

4. As the image begins execution, its (read-only) pages are faulted in from the image file.

Because the pages mapped by the data control area might still be resident (on the standby list), this is the one case in which two copies of the same data are in two different pages in memory. However, this duplication does not result in a data consistency issue, because, as mentioned, the data control area has already been flushed to disk, so the pages read from the image are up to date.

![](images/page_328_image_1.webp)

## EXPERIMENT: Viewing Control Areas

To find the address of the control area structures for a file, you must first get the address of the file object in question. You can obtain this address by dumping the process handle table with the !handle command and noting the object address of a file object. Although the kernel debugger !file command displays the basic information in a file object, it doesn't display the pointer to the section object pointers structure. However, since file objects are defined in the public DDK header file \ddk\inc\ntddk.h, you can look up the offset (0x20 in Windows NT 4.0). So, simply examine the pointer at offset 0x20 into the file object, and you'll have the section object pointers structure. That structure is also defined in ntddk.h. It consists of three 32-bit pointers: a pointer to the data control area, a pointer to the shared cache map (explained in Chapter 8), and a pointer to the image control area. From the section object pointers structure, you can obtain the address of a control area for the file (if one exists) and feed that address into the !ca command.

Another technique is to display the list of all control areas with the !memusage command. The following excerpt is from the output of this command.

```txt
KDx86> !memusage
loading PFN database...........................
    Zeroed:     645 ( 2580 kb)
    Free:      4 (   16 kb)
    Standby:   2185 ( 8740 kb)
    Modified:    590 ( 2360 kb)
ModifiedNoWrite:     0 (   0 kb)
Active/Valid:   6815 ( 27260 kb)
Transition:      0 (   0 kb)
Unknown:      0 (   0 kb)
TOTAL:   10239 ( 40956 kb)
```

```txt
Usage Summary in KiloBytes (Kb):
Control Valid Standby Dirty Shared Locked PageTables name
8054e9a8 8 360 0 0 0 0 mapped_file( eudora32.dll )
8055a5a8 0 792 0 0 0 0 mapped_file( MM2048.DAT )
8062d8e8 2080 44 0 0 0 0 No Name for File
80607328 180 256 0 84 0 0 mapped_file( OLE32.DLL )
8062e9a8 948 32 0 0 0 0 No Name for File
805ed208 8 0 0 0 0 mapped_file( MSV1_0.DLL )
```

(continued)

## EXPERIMENT: Viewing Control Areas continued

The "Control" column points to the control area structure that describes the mapped file. You can display control areas, segments, and subsections with the kernel debugger !ca command. This output is from a !ca command:

```txt
kd> !ca ffb6b208
ControlArea @ffb6b208
  Segment:    e17d2008     Flink           0   Blink:            0
  Section Ref       1      Pfn Ref          1   Mapped Views:    1
  User Ref        0      Subsections    1   Flush Count:      0
  File Object ff35e548     ModWriteCount    0   System Views:    1
  Flags (8080) File WasPurged

  File: \TEMP\ICD1.tmp\com\ms\win32\MIXERCONTROLDETAILS_LISTTEXT.class

Segment @ e17d2008:
  Base address       0   Total Ptes      100   NonExtendPtes:    100
  Image commit       0   ControlArea ffb6b208   SizeOfSegment:   0   100000
  Image Base         0   Committed          0   PTE Template:   4fdcd2
  Based Addres       0   ProtoPtes   e17d2040   Image Info:          0

Subsection 1. @ ffb6b238
  ControlArea: ffb6b208 Starting Sector 0 Number Of Sectors 100
  Base Pte    e17d2040 Ptes In subsect     100 Unused Ptes          0
  Flags            60 Sector Offset         0 Protection          6
```

## Conclusion

In this chapter, we've examined how the Windows NT memory manager implements 32-bit virtual memory management. As with most 32-bit operating systems, each process is given access to a private 32-bit address space, protecting one process's memory from another's but allowing processes to share memory efficiently and securely. Advanced capabilities, such as the inclusion of mapped files and the ability to sparsely allocate memory, are also available. The Win32 environment subsystem makes most of the memory manager's capabilities available to applications through the Win32 API.

The memory manager's implementation relies on lazy-evaluation techniques whenever possible to avoid performing time-consuming and unnecessary operations unless they are required. It is also self-tuning, adapting to both large multiprocessor servers as well as uniprocessor desktop workstations.

One aspect of the memory manager that I didn't describe in this chapter is its tight integration with the cache manager, which I'll cover in Chapter 8. But before we get to that, let's take a closer look at the Windows NT security mechanisms.