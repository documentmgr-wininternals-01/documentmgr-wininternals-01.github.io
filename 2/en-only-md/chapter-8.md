
# Cache Manager

The Microsoft Windows NT cache manager is a set of kernel-mode functions and system threads that cooperate with the memory manager to provide data caching for all Windows NT file system drivers (both local and network). In this chapter, I'll explain how the Windows NT cache manager, including its key internal data structures and functions, works; how it is sized at system initialization time; how it interacts with other elements of the operating system; and how you can observe its activity through performance counters. I'll also describe the four flags on the Win32 CreateFile function that affect file caching.

NOTE None of the internal functions of the cache manager are outlined in this chapter beyond the depth required to explain how the cache manager works. The programming interfaces to the cache manager are defined in the Windows NT Installable File System (IFS) kit. As of this writing, the kit includes the C header files that define the interfaces as well as sample file system drivers, including the source code to the FAT file system and a network redirector. Future versions of the kit might include more complete documentation of the interfaces. For more information about the IFS kit, see http://microsoft.com/hwdev/ntifskit.

## Key Features of the Windows NT Cache Manager

The Windows NT cache manager has several key features:

■ Supports all file system types (both local and network), thus removing the need for each file system to implement its own cache management code

■ Uses the memory manager to control what parts of what files are in physical memory (trading off demands for physical memory between user processes and the operating system)

\- Caches data on a virtual block basis (offsets within a file)—in contrast to most caching systems, which cache on a logical block basis (offsets within a disk partition)—allowing for intelligent read-ahead and high-speed access to the cache without involving file system drivers (This method of caching, called fast I/O, is described later in the chapter.)

■ Supports “hints” passed by applications at file open time (such as random vs. sequential access, temporary file creation, and so on)

■ Supports recoverable file systems (for example, those that use transaction logging) to recover data after a system failure

Although I'll talk more throughout this chapter about how these features are used in the cache manager, in this section I'll introduce you to the concepts behind these features.

## Single, Centralized System Cache

Some operating systems rely on each individual file system to cache data, a practice that results either in duplicated caching and memory management code in the operating system or in limitations on the kinds of data that can be cached. In contrast, Windows NT offers a centralized caching facility that caches all externally stored data, whether on local hard disks, floppy disks, network file servers, or CD-ROMs. Any data can be cached, whether it's user data streams (the contents of a file and the ongoing read and write activity to that file) or file system metadata (such as directory and file headers). As you'll discover in this chapter, the method Windows NT uses to access the cache depends on the type of data being cached.

## The Memory Manager

One unusual aspect of the Windows NT cache manager is that it never knows how much cached data is actually in physical memory. This statement might sound strange, since the purpose of a cache is to keep a subset of frequently accessed data in physical memory as a way to improve I/O performance. The reason Windows NT cache manager doesn't know how much data is in physical memory is that it accesses data by mapping views of files into system virtual address spaces, using standard section objects (file mapping objects in Win32 terminology). (Section objects are the basic primitive of the memory manager and are explained in detail in Chapter 5.) As addresses in these mapped views are accessed, the memory manager pages in blocks that are not in physical memory. And when memory demands dictate, the memory manager pages data out of the cache and back to the files that are open in (mapped into) the cache.

By caching on the basis of a virtual address space using mapped files, the cache manager avoids generating read or write I/O request packets to access the data for files it is caching. Instead, it simply copies data to or from the virtual addresses where the portion of the cached file is mapped and relies on the memory manager to fault in (or out) the data into (or out of) memory as needed. This process allows the memory manager to make global trade-offs on how much memory to give to the system cache versus to the user processes. (The cache manager also initiates I/O, such as lazy writing, which is described later in the chapter; however, it calls the memory manager to write the pages.) Also, as you'll learn in the next section, this design makes it possible for processes that open cached files to see the same data as do those processes mapping the same file into their user address spaces.

## Cache Coherency

One important function of a cache manager is to ensure that any process accessing cached data will get the most recent version of that data. A problem can arise when one process opens a file (and hence the file is cached) while another process maps the file into its address space directly (using the Win32 MapViewOfFile function). This potential problem doesn't occur under Windows NT because both the cache manager and the user applications that map files into their address spaces use the same memory management file mapping services. Because the memory manager guarantees that it has only one representation of each unique mapped file (regardless of the number of section objects or mapped views), it maps all views of a file (even if they overlap) to a single set of pages in physical memory, as shown in Figure 8-1. (For more information on how the memory manager works with mapped files, see Chapter 5.)

So, for example, if Process 1 has a view of the file mapped into its address space and Process 2 is accessing the same view via the system cache, Process 2 will see any changes that Process 1 makes as they're made, not as they're flushed. The memory manager won't flush all user-mapped pages—only those that it knows have been written to (because they have the modified bit set). Therefore, any process accessing a file under Windows NT always sees the most up-to-date version of that file, even if some processes have the file open through the I/O system and others have the file mapped into their address space using the Win32 file mapping functions.

NOTE Cache coherency is a little more difficult for network redirectors than for local file systems because network redirectors must implement additional flushing and purge operations to ensure cache coherency when accessing network data.

![](images/page_391_image_1.webp)

Figure 8-1

Coherent caching scheme

## Virtual Block Caching

Most operating system cache managers (including Novell NetWare, OpenVMS, OS/2, and most UNIX systems) cache data on the basis of logical blocks. With this method, the cache manager keeps track of which blocks of a disk partition are in the cache. The Windows NT cache manager, in contrast, uses a method known as virtual block caching, in which the cache manager keeps track of which parts of which files are in the cache. The cache manager is able to monitor these file portions by mapping 256-KB views of files into system virtual address spaces, using special system cache routines found in the memory manager. This approach has the following key benefits:

It opens up the possibility of doing intelligent read-ahead; because the cache tracks which parts of which files are in the cache, it can predict where the caller might be going next.

It allows the I/O system to bypass going to the file system for requests for data that is already in the cache (fast I/O). Because the cache manager knows which parts of which files are in the cache, it can return the address of cached data to satisfy an I/O request without having to call the file system.

Details of how intelligent read-ahead and fast I/O work are provided later in this chapter.

## Stream-Based Caching

Windows NT's cache manager is also designed to do stream caching, as opposed to file caching. A stream is a sequence of bytes within a file. Some file systems, such as NTFS, allow a file to contain more than one stream; the cache manager accommodates such file systems by caching each stream independently. NTFS can exploit this feature by organizing its master file table (described in Chapter 9) into streams and by caching these streams as well. In fact, although the Windows NT cache manager might be said to cache files, it in fact caches streams (all files have at least one stream of data) identified by both a filename and, if more than one stream exists in the file, a stream name.

## Recoverable File System Support

Recoverable file systems such as NTFS are designed to reconstruct the disk volume structure after a system failure. This capability means that I/O operations in progress at the time of a system failure must be either entirely completed or entirely backed out from the disk when the system is restarted. Half-completed I/O operations can corrupt a disk volume and even render an entire volume inaccessible. To avoid this problem, a recoverable file system maintains a log file in which it records every update it intends to make to the file system structure (the file system's metadata) before it writes the change to the volume. If the system fails, interrupting volume modifications in progress, the recoverable file system uses information stored in the log to reissue the volume updates.

NOTE The term metadata applies only to changes in the file system structure: file and directory creation, renaming, and deletion.

To guarantee a successful volume recovery, every log file record documenting a volume update must be completely written to disk before the update itself is applied to the volume. Because disk writes are cached, the cache manager and the file system must work together to ensure that the following actions occur, in sequence:

1. The file system writes a log file record documenting the volume update it intends to make.

2. The file system calls the cache manager to flush the log file record to disk.

3. The file system writes the volume update to the cache; that is, it modifies its cached metadata.

4. The cache manager flushes the altered metadata to disk, updating the volume structure. (Actually, log file records are batched before being flushed to disk, as are volume modifications.)

When a file system writes data to the cache, it can supply a logical sequence number (LSN) that identifies the record in its log file, which corresponds to the cache update. The cache manager keeps track of these numbers, recording the lowest and highest LSNs (representing the oldest and newest log file records) associated with each page in the cache. In addition, data streams that are protected by transaction log records are marked as “no write” by NTFS so that the modified page writer won’t inadvertently write out these pages before the corresponding log records are written. (When the modified page writer sees a page marked this way, it moves the page to a special list that the cache manager then flushes at the appropriate time, such as when lazy writer activity takes place.)

When it prepares to flush a group of dirty pages to disk, the cache manager determines the highest LSN associated with the pages to be flushed and reports that number to the file system. The file system can then call the cache manager back, directing it to flush the log file up to the high-water mark represented by the reported LSN. After the cache manager flushes the log file up to that LSN, it flushes the corresponding volume structure updates to disk, thus ensuring that it records what it's going to do before actually doing it. These interactions between the file system and the cache manager guarantee the recoverability of the disk volume after a system failure.

## Cache Structure

Because the Windows NT system cache manager caches data on a virtual basis, it is given a region of system virtual address spaces to manage (instead of a region of physical memory). The cache manager then divides each address space region into 256-KB slots called views, as shown in Figure 8-2 on the following page. (For a detailed description of the layout of system space, see Chapter 5.)

At a file's first I/O (read or write) operation, the cache manager maps a 256-KB view of the 256-KB-aligned region of the file that contains the requested data into a free slot in the system cache. For example, if 10 bytes starting at an offset of 300,000 bytes were read into a file, the view that would be mapped would begin at offset 262144 (the second 256-KB-aligned region of the file) and extend for 256 KB.

![](images/page_395_image_1.webp)

Figure 8-2

System cache address space (Intel-specific)

The cache manager maps views of files into slots in the cache on a round-robin basis, mapping the first requested view into the first 256-KB slot, the second view into the second 256-KB slot, and so forth, as shown in Figure 8-3. In this example, File B was mapped first, File A second, and File C third, so File B's mapped chunk occupies the first slot in the cache. Notice that although File C is only 100 KB (and thus smaller than one of the views in the system cache), it requires its own 256-KB slot in the cache.

Views of files remain mapped into the system cache until all handles to the file they correspond to are closed. A view is marked active, however, only during a read or write operation to or from the file. If the cache manager needs to map a view of a file and there are no more free slots in the cache, it will unmap the oldest inactive view and use that slot. If no views are available, an I/O error is returned, indicating that insufficient system resources were available to perform the operation. Given that views are marked active only during a read or write operation, however, this scenario is extremely unlikely since thousands of files would have to be accessed simultaneously for this situation to occur.

System cache

![](images/page_396_image_2.webp)

Figure 8-3

Files of varying sizes mapped into the system cache

## Cache Size

In the following sections, I'll explain how Windows NT computes the size of the system cache (both virtually and physically). As with most calculations related to memory management, the size of the system cache depends on a number of factors, including memory size and which version of Windows NT is running.

## Cache Virtual Size

The virtual size of the system cache is a function of the amount of physical memory installed. The default size is 64 MB on x86 systems and 128 MB on Alpha systems. If the system has more than 4032 pages of physical memory (16 MB on x86 systems, 32 MB on Alpha systems), the cache size is set to 128 MB plus 64 MB for each additional 1024 pages: 4 MB on x86 systems and 8 MB on Alpha systems. (As always, details such as these are subject to change in future releases.) For example, an x86 system with 64 MB of physical memory has 16,384 pages. Using the above algorithm, the virtual size of the system cache for this computer will be:

$$
1 2 8 \mathrm{MB} + (1 6 3 8 4 \text {pages} - 4 0 3 2 \text {pages}) / 1 0 2 4 \text {pages} * 6 4 \mathrm{MB} = 9 0 0 \mathrm{MB}
$$

Table 8-1 shows the minimum and maximum virtual size of the system cache, along with the start and end addresses.

Table 8-1 Size and Location of System Data Cache

| Platform | Address Range | Minimum/Maximum Virtual Size |
| --- | --- | --- |
| x86 2-GB system space | 0xC1000000-E0FFFFFFF | 64–512 MB |
| x86 1-GB system space | 0xC1000000-DCFFFFFFF | 64–448 MB |
| Alpha 2-GB system space | 0xC4000000-DDFFFFFFF | 128–416 MB |

Table 8-2 lists the system variables that contain the virtual size and address of the system cache.

Table 8-2 System Variables for the Virtual Size and Address of the System Cache

| System Variable | Description |
| --- | --- |
| MmSystemCacheStart | Starting virtual address of cache |
| MmSystemCacheEnd | Ending virtual address of cache |
| MmSizeOfSystemCacheInPages | Maximum size of cache in pages |

## Cache Physical Size

As mentioned earlier, one of the key differences in the design of the Windows NT cache manager from that of other operating systems is the delegation of physical memory management to the global memory manager. Because of this, the existing code that handles working set expansion and trimming as well as manages the modified and standby list is also used to control the size of the system cache, dynamically balancing demands for physical memory between processes and the operating system.

The system cache doesn't have its own working set but rather shares a single system set that includes cache data, paged pool, pageable NTOSKRNL code, and pageable driver code. As explained in the section "System Working Set" in Chapter 5 (on page 282), this single working set is called internally the system cache working set even though the system cache is just one of the components that contribute to it. For the purposes of this book, I'll refer to this working set simply as the system working set.

You can examine the physical size of the system cache compared to that of the total system working set as well as page fault information on the system working set by examining the performance counters or system variables listed in Table 8-3.

Table 8-3 System Variables for the Physical Size of the System Cache and Page Fault Information

| Performance Counter (in bytes) | System Variable (in pages) | Description |
| --- | --- | --- |
| Memory: System Cache Resident Bytes | MmSystemCachePage | Physical memory consumed by the system cache. |
| Memory: Cache Bytes | MmSystemCacheWs.Working-SetSize | Total size of the system working set (including the cache, paged pool, and pageable code). This is not the size of the cache (as the name implies)! |
| Memory: Cache Bytes Peak | MmSystemCacheWs.Peak | Peak system working set size. |
| Memory: Cache Faults/Sec | MmSystemCacheWs.Page-FaultCount | Page faults in the system working set (not just the cache). |

Most utilities that claim to display the size of the system cache (such as Task Manager, Pview, Pstat, Pmon, Perfmtr, and so on) in fact display the total system working set size, not just the cache size. The reason for this inaccuracy is that the performance counter Memory: Cache Bytes (see Table 8-3) returns the total system working set size, which includes the system cache, paged pool, and pageable system code, even though the name and explanatory text imply that it represents just the cache size. For example, if you start Task Manager (by pressing Ctrl-Shift-Esc) and click the Performance tab, the field named File Cache is actually the system working set size, as you can see in Figure 8-4.

![](images/page_399_image_1.webp)

Figure 8-4

The Windows NT Task Manager does not report the size of the system cache

A number of internal system variables control working set expansion and trimming, such as MmWorkingSetReductionMaxCacheWs, MmWorkingSetReductionMinCacheWs, MmWorkingSetVolReductionMaxCacheWs, and MmPeriodicAggressiveCacheWsMin. Although I don't cover these variables in detail in this book, in Chapter 5, I do describe the memory manager's general policies for working set management.

## Cache Data Structures

The cache manager uses these data structures to keep track of cached files:

■ Each 256-KB slot in the system cache is described by a virtual address control block.

Each separately opened cached file has a private cache map, which contains information used to control read-ahead (discussed later in the chapter).

Each cached file has a single shared cache map structure, which points to slots in the system cache that contain mapped views of the file.

These structures and their relationships are described in the next sections.

## Systemwide Cache Data Structures

The cache manager keeps track of the state of the views in the system cache using an array of data structures called virtual address control blocks (VACBs). During system initialization, the cache manager allocates a single chunk of nonpaged pool to contain all the VACBs required to describe the system cache. It stores the address of the VACB array in the variable CcVacbs. Each VACB represents one 256-KB view in the system cache, as shown in Figure 8-5. The structure of a VACB is shown in Figure 8-6.

![](images/page_400_image_3.webp)

Figure 8-5

System VACB array

| Virtual address in system cache |
| --- |
| Pointer to shared cache map |
| File offset |
| Active count |

Figure 8-6

VACB structure

As you can see in Figure 8-6, the first field in a VACB is the virtual address of the data in the system cache. The second field is a pointer to the shared cache map structure, which identifies which file is cached. The third field identifies the offset within the file at which the view begins (always based on a 256-KB granularity). Finally, the VACB contains the number of references to the view, that is, how many active reads or writes are accessing the view. During an I/O operation on a file, the file's VACB reference count is incremented and then decremented when the I/O operation is over. For access to file system metadata, the active count represents how many file system drivers have the pages in that view locked into memory.

## Per-File Cache Data Structures

Each open handle to a file has a corresponding file object. (File objects are explained in detail in Chapter 7.) If the file is cached, the file object points to a private cache map structure that contains the location of the last two reads so that the cache manager can perform intelligent read-ahead (described in the section “Intelligent Read-Ahead” on page 382). In addition, all the private cache maps for a file object are linked together.

Each cached file (as opposed to file object) has a shared cache map structure that describes the state of the cached file, including its size and (for security reasons) its valid data length. (The function of the valid data length field is explained in the section “Write-Back Caching and Lazy Writing” on page 379) The shared cache map also points to the section object pointers (maintained by the memory manager), which describe the file’s mapping into virtual memory, the list of private cache maps associated with that file, and any VACBs that describe currently mapped views of the file in the system cache. (See page 301 in Chapter 5 for more about section object pointers.) The relationships among these per-file cache data structures are illustrated in Figure 8-7.

When asked to read from a particular file, the cache manager must determine the answers to two questions:

1. Is the file in the cache?

2. If so, which VACB, if any, refers to the requested location?

In other words, the cache manager must find out whether a view of the file at the desired address is mapped into the system cache. If no VACB contains the desired file offset, the requested data is not currently mapped into the system cache.

![](images/page_402_image_1.webp)

## Figure 8-7

Per-file cache data structures

To keep track of which views for a given file are mapped into the system cache, the cache manager maintains an array of pointers to VACBs, the VACB index array. The first entry in the VACB index array refers to the first 256 KB of the file, the second entry to the second 256 KB, and so on. The diagram in Figure 8-8 on the following page shows four different sections of three different files that are currently mapped into the system cache.

When a process accesses a particular file in a given location, the cache manager looks in the appropriate entry in the file's VACB index array to see whether the requested data has been mapped into the cache. If the array entry is nonzero (and hence contains a pointer to a VACB), the area of the file being referenced is in the cache. The VACB, in turn, points to the location in the system cache where the view of the file is mapped. If the entry is zero, the cache manager must find a free slot in the system cache (and therefore a free VACB) to map the required view.

![](images/page_403_image_1.webp)

Figure 8-8

VACB index arrays

As a size optimization, the shared cache map contains a VACB index array that is 4 entries in size. Since each VACB describes 256 KB, this small fixed-size array can describe a file of up to 1 MB. If a file is larger than 1 MB, a separate VACB index array is allocated from nonpaged pool, based on the size of the file divided by 256 KB and rounded up in the case of a remainder. The shared cache map then points to this separate structure.

## Cache Operation

In this section, you'll see how the cache manager implements reading and writing file data on behalf of file system drivers. Keep in mind that the cache manager is involved in file I/O only when a file is opened (for example, using the Win32 CreateFile function). Mapped files do not go through the cache manager, nor do files opened with the FILE\_FLAG\_NO\_BUFFERING flag set.

## Write-Back Caching and Lazy Writing

The Windows NT cache manager implements a write-back cache with lazy write. This means that data written to files is first stored in memory in cache pages and then written to disk later. Thus, write operations are allowed to accumulate for a short time and are then flushed to disk all at once, reducing the overall number of disk I/O operations.

The cache manager must explicitly call the memory manager to flush cache pages because the memory manager writes memory contents to disk only when demand for physical memory exceeds supply, as is appropriate for volatile data. Cached file data, however, represents nonvolatile disk data. If a process modifies cached data, the user expects the contents to be reflected on disk in a timely manner.

The decision about how often to flush the cache is an important one. If the cache is flushed too frequently, system performance will be slowed by unnecessarily increased I/O. If the cache is flushed too rarely, you risk losing modified file data in the case of a system failure (a loss especially irritating to users who know that they asked the application to save the changes) and running out of physical memory (because it's being used by an excess of modified pages).

To balance these concerns, once per second a system thread created by the cache manager—the lazy writer—queues one quarter of the dirty pages in the system cache to be written to disk. The I/O operations are actually performed by system worker threads from the systemwide critical worker thread pool.

NOTE For C2-secure file systems (such as NTFS), the cache manager provides a means for the file system to track when and how much data has been written to a file. After the lazy writer flushes dirty pages to the disk, the cache manager notifies the file system, instructing it to update its view of the valid data length for the file.

You can examine the activity of the lazy writer by examining the cache performance counters or system variables listed in Table 8-4.

Table 8-4 System Variables for Examining the Activity of the Lazy Writer

| Performance Counter (frequency) | System Variable (count) | Description |
| --- | --- | --- |
| Cache: Lazy Write Flushes/Sec | CcLazyWriteIos | Number of lazy writer flushes |
| Cache: Lazy Write Pages/Sec | CcLazyWritePages | Number of pages written by the lazy writer |

## Calculating the Dirty Page Threshold

The dirty page threshold is the number of pages that the system cache keeps in memory before waking up the lazy writer system thread to write out pages back to the disk. This value is computed at system initialization time and depends on physical memory size and the value of the registry key \System...\Control\SessionManager\Memory Management\LargeSystemCache. This key is 0 by default on both Windows NT Workstation and Windows NT Server. It can be adjusted only on Windows NT Server systems, by modifying the properties of the server's network service within the Network applet in Control Panel. (Even though this service exists on Windows NT Workstation, its parameters can't be adjusted.) Figure 8-9 shows the dialog box you use when modifying the properties of the Server network service.

![](images/page_405_image_3.webp)

Figure 8-9

Server dialog box, which is used to modify the amount of memory allocated for local and network applications in Windows NT Server

The setting shown in Figure 8-9, Maximize Throughput For Network Applications, is the default—the LargeSystemCache key is 0. Changing the setting to Maximum Throughput For File Sharing would change the value of LargeSystemCache from 0 to 1. The settings Minimize Memory Used and Balance change LargeSystemCache back to 0. Although each of the four settings in the Server dialog box affect the behavior of the file server service, they also modify the value of LargeSystemCache, which affects the system cache in general (for both local and network file access).

Table 8-5 contains the algorithm used to calculate the dirty page threshold. The calculations in Table 8-5 are overridden if the system maximum working set size is greater than 4 MB—and it often is. (See page 284 in Chapter 5 to find out how the memory manager chooses system working set sizes, that is, how it determines whether the size is small, medium, or large.) When the maximum working set size exceeds 4 MB, the dirty page threshold is set to the value of the system maximum working set size minus 2 MB.

Table 8-5 Algorithm for Calculating the Dirty Page Threshold

| System Memory Size | Dirty Page Threshold |
| --- | --- |
| Small | Physical pages / 8 |
| Medium | Physical pages / 4 |
| Large and registry | Sum of the above two values |
| LargeSystemCache=0 |  |
| Large and registry | Same as preceding entry; however, if the computed value is less than the size of physical memory, the dirty page threshold is set to the size of physical memory. |
| LargeSystemCache=1 |  |

## Disabling Lazy Writing for a File

If you create a temporary file by specifying the FILE\_ATTRIBUTE\_TEMP-ORARY flag on the Win32 CreateFile function, the lazy writer won't write dirty pages to the disk unless there is a severe shortage of physical memory. This characteristic of the lazy writer improves system performance—the lazy writer doesn't immediately write data to a disk that might ultimately be discarded.

## Forcing the Cache to Write Through to Disk

Because some applications can't tolerate even momentary delays between writing a file and seeing the updates on disk, the cache manager also supports write-through caching on a per-file basis; changes are written to disk as soon as they're made. To turn on write-through caching, set the FILE\_FLAG\_WRITE\_THROUGH flag when opening a file. Alternatively, a thread can explicitly flush an open file using the Win32 FlushFileBuffers function when it reaches a point at which the data needs to be written to disk. You can observe cache flush operations that are the result of write-through I/O requests or explicit calls to FlushFileBuffers via the performance counters or system variables shown in Table 8-6.

Table 8-6 System Variables for Viewing Cache Flush Operations

| Performance Counter (frequency) | System Variable (count) | Description |
| --- | --- | --- |
| Cache: Data Flushes/Sec | CcDataFlushes | Number of times cache pages were flushed explicitly or because of write through |
| Cache: Data Flush Pages/Sec | CcDataPages | Number of pages flushed explicitly or because of write through |

## Flushing Mapped Files

If the lazy writer must write data to disk from a view that's also mapped into another process's address space, the situation becomes a little more complicated because the cache manager will only know about the pages it has modified. (Pages modified by another process are known only to that process because the modified bit in the page table entries for modified pages are kept in the process private page tables.) To address this situation, the memory manager informs the cache manager when a user maps a file. When such a file is flushed in the cache (for example, as a result of a call to the Win32 FlushFileBuffers function), the cache manager writes the dirty pages in the cache and then notices that the file is also mapped by another process. It then flushes the entire view of the section in order to write out pages that might have been modified by the second process. If a user maps a view of a file that is also open in the cache, when the view is unmapped, the modified pages are marked as dirty so that when the lazy writer thread later flushes the view, those dirty pages will be written to disk. This procedure works as long as the sequence occurs in the following order:

1. A user unmaps the view.

2. A process flushes file buffers.

If this sequence is not followed, you can't predict which pages will be written to disk.

## Intelligent Read-Ahead

The Windows NT cache manager uses the principle of spatial locality to perform intelligent read-ahead by predicting what data the calling process is likely to read next based on the data that it is reading currently. Because the system cache is based on virtual addresses, which are contiguous for a particular file, it doesn't matter whether they're juxtaposed in physical memory. File read-ahead for logical block caching is an impossibility because that cache system is based on the relative positions of the accessed data on the disk, and of course, files are not necessarily stored contiguously on disk.

The two types of read-ahead—virtual address read-ahead and asynchronous read-ahead with history—are explained in the next two sections. You can examine read-ahead activity by using the Cache: Read Aheads/Sec performance counter or the CcReadAheadIos system variable.

## Virtual Address Read-Ahead

Recall from Chapter 5 that when the memory manager resolves a page fault, it reads into memory several pages near the one explicitly accessed, a method called in-page clustering. For applications that read sequentially, this virtual address read-ahead operation reduces the number of disk reads necessary to retrieve data. The only disadvantage to the memory manager's method is that because this read-ahead is done in the context of resolving a page fault it must be performed synchronously, while the thread waiting on the data being paged back into memory is waiting. The cache manager improves on this scheme for cached files by prereading their data asynchronously. When called to retrieve cached data, the cache manager first accesses the requested virtual page to satisfy the request and then queues an additional I/O request to retrieve additional data to a system worker thread. The worker thread then executes in the background, reading additional data in 64-KB blocks in anticipation of the caller's next read request. The preread pages are faulted into memory while the program continues executing so that when the caller requests the data, it's already in memory.

## Asynchronous Read-Ahead with History

The virtual address read-ahead performed by the cache manager improves I/O performance, but its benefits are limited to sequentially accessed data. To extend read-ahead benefits to certain cases of randomly accessed data, the cache manager maintains a history of the last two read requests in the private cache map for the file handle being accessed, a method known as asynchronous read-ahead with history. If a pattern can be determined from the caller's apparently random reads, the cache manager extrapolates it. For example, if the caller reads page 4000 and then page 3000, the cache manager assumes that the next page the caller will require is page 2000 and prereads it.

NOTE Although a caller must issue a minimum of three read operations to establish a predictable sequence, only two are stored in the private cache map.

To make read-ahead even more efficient, the Win32 CreateFile function provides a flag indicating sequential file access: FILE\_FLAG\_SEQUENTIAL\_SCAN. If this flag is set, the cache manager doesn't keep a read history for the caller for prediction but instead performs sequential read-ahead. It also reads ahead three times as much data (192 KB instead of 64 KB) using a separate I/O operation for each read. As the caller continues reading, the cache manager prereads additional blocks of data, always staying about 192 KB ahead of the caller. Although the asynchronous read-ahead with history technique uses more memory than the standard read-ahead, it minimizes disk I/O and further improves the performance of applications reading large amounts of cached sequential data. The Cache: Read Aheads/Sec performance counter indicates sequential access read-ahead operations.

For applications that have no predictable read pattern, the FILE\_FLAG\_RANDOM\_ACCESS flag can be specified when the file is open. This flag instructs the cache manager not to attempt to predict where the application is reading next and thus disables read-ahead. This flag isn't currently implemented in Windows NT 4.0, however, but it will be in Windows NT 5.0. In the meantime, applications that know they are doing random file I/O should specify this flag now, even though it won't affect the cache manager until Windows NT 5.0.

Windows NT 5.0 NOTE The FILE\_FLAG\_RANDOM\_ACCESS flag, which is currently ignored, will be supported by the cache manager in Windows NT 5.0.

## System Threads

As mentioned earlier, the cache manager performs lazy write and read-ahead I/O operations by submitting requests to the common critical system worker thread pool. However, it does limit the use of these threads to one less than the total number of critical worker system threads for small and medium memory systems (two less than the total for large memory systems).

Internally, the cache manager organizes its work requests into two lists (though these are serviced by the same set of executive worker threads):

■ The express queue is used for read-ahead operations.

■ The regular queue is used for lazy write scans (for dirty data to flush), write behinds, and lazy closes.

To keep track of the work items the worker threads need to perform, the cache manager creates its own internal look-aside list, a fixed-length list of worker queue item structures. (Look-aside lists are discussed in Chapter 5.) The number of worker queue items depends on system size: 32 for small-memory systems, 64 for medium-memory systems, 128 for large-memory Windows NT Workstation systems, and 256 for large-memory Windows NT Server systems.

## Fast I/O

Whenever possible, reads and writes to cached files are handled by a high-speed mechanism named fast I/O. Fast I/O is a means of reading or writing a cached file without going through the work of generating an I/O request packet (IRP), as described in Chapter 7. With fast I/O, the I/O manager calls the file system driver's fast I/O routine to see whether I/O can be satisfied directly from the cache manager without generating an IRP.

Because the Windows NT cache manager keeps track of which blocks of which files are in the cache, file system drivers can use the cache manager to access file data simply by copying to or from pages mapped to the actual file being referenced without going through the overhead of generating an IRP.

Fast I/O doesn't always occur. For example, the first read or write to a file requires setting up the file for caching (mapping the file into the cache and setting up the cache data structures, as explained in the section "Cache Data Structures" on page 374). Also, if the caller specified an asynchronous read or write, fast I/O isn't used since the caller might be stalled during paging I/O operations required to satisfy the buffer copy to or from the system cache and thus not really providing the requested asynchronous I/O operation. But even on a synchronous I/O, the file system driver might decide that it can't process the I/O operation using the fast I/O mechanism, say, for example, if the file in question has a locked range of bytes (as a result of calls to the Win32 LockFile and UnlockFile functions). Because the cache manager doesn't know what parts of what files are locked, the file system driver must check the validity of the read or write, which requires generating an IRP. The decision tree for fast I/O is shown in Figure 8-10 on the following page.

These steps are involved in servicing a read or a write with fast I/O:

1. A thread performs a read or write operation.

2. If the file is cached and the I/O is synchronous, the request passes to the fast I/O entry point of the file system driver. If the file is not cached, the file system driver sets up the file for caching so that the next time, fast I/O can be used to satisfy a read or write request.

3. If the file system driver's fast I/O routine determines that fast I/O is possible, it calls the cache manager read or write routine to access the file data directly in the cache. (If fast I/O is not possible, the file system driver returns to the I/O system, which then generates an IRP for the I/O and eventually calls the file system's regular read routine.)

![](images/page_411_image_1.webp)

## Figure 8-10

## Fast I/O decision tree

4. The cache manager translates the supplied file offset into a virtual address in the cache.

5. For reads, the cache manager copies the data from the cache into the buffer of the process requesting it; for writes, it copies the data from the buffer to the cache.

6. One of the following actions occurs:

For reads, the read-ahead information in the caller's private cache map is updated.

☐ For writes, the dirty bit of any modified page in the cache is set so that the lazy writer will know to flush it to disk.

☐ For write-through files, any modifications are flushed to disk. NOTE The fast I/O path is not limited to occasions when the requested data already resides in physical memory. As noted in steps 5 and 6 of the preceding list, the cache manager simply accesses the virtual addresses of the already opened file where it expects the data to be. If a cache miss occurs, the memory manager dynamically pages the data into physical memory.

The performance counters or system variables listed in Table 8-7 can be used to determine the fast I/O activity on the system.

Table 8-7 System Variables for Determining Fast I/O Activity

| Performance Counter (frequency) | System Variable (count) | Description |
| --- | --- | --- |
| Cache: Synch Fast Reads/Sec | CcFastReadWait | Synchronous reads that were handled as fast I/O requests |
| Cache: Async Fast Reads/Sec | CcFastReadNoWait | Asynchronous reads that were handled as fast I/O requests (These are always zero because asynchronous fast reads aren’t done in Windows NT.) |
| Cache: Fast Read Resource Misses/Sec | CcFastReadResourceMiss | Fast I/O operations that couldn’t be satisfied because of resource conflicts (This situation can occur with FAT but not with NTFS.) |
| Cache: Fast Read Not Possibles/Sec | CcFastReadNotPossible | Fast I/O operations that couldn’t be satisfied (The file system driver decides; for example, files with byte range locks can’t use fast I/O.) |

## Cache Support Routines

The first time a file is accessed, the file system driver is responsible for determining whether some part of the file is mapped in the system cache. If not, it must call the CcInitializeCacheMap function to set up the per-file data structures described in the preceding section.

Once a file is set up for cached access, the file system driver calls one of several functions to access the data in the file. There are three primary methods for accessing cached data, each intended for a specific situation.

■ The first method (copy read) copies user data between cache buffers in system space and a process buffer in user space.

\- The second method (mapping and pinning) reads and writes data directly to cache buffers using virtual addresses.

■ The third method (physical memory access) reads and writes data directly to cache buffers using physical addresses.

File system drivers must provide two versions of the file read operation—cached and noncached—to prevent an infinite loop when the memory manager processes a page fault. When the memory manager resolves a page fault by calling the file system to retrieve data from the file (via the device driver, of course), it must specify this noncached read operation by setting the “no cache” flag in the IRP.

The next three sections explain these cache access mechanisms, their purpose, and how they are used.

## Copying to and from the Cache

Because the system cache is in system space, it is mapped into the address space of every process. As with all system space pages, however, cache pages are not accessible from user mode, since that would be a potential security hole. (For example, a process might not have the rights to read a file whose data is currently contained in some part of the system cache.) Thus, user application file reads and writes to cached files must be serviced by kernel-mode routines that copy data between the cache's buffers in system space and the application's buffers residing in the process address space. The functions that file system drivers can use to perform this operation are listed in Table 8-8.

Table 8-8 Kernel-Mode Functions for Copying to and from the Cache

| Function | Description |
| --- | --- |
| CcCopyRead | Copies a specified byte range from the system cache to a user buffer |
| CcFastCopyRead | Faster variation of CcCopyRead but limited to 32-bit file offsets and synchronous reads (used by NTFS, not FAT) |
| CcCopyWrite | Copies a specified byte range from a user buffer to the system cache |
| CcFastCopyWrite | Faster variation of CcCopyWrite but limited to 32-bit file offsets and synchronous, non-write-through writes (used by NTFS, not FAT) |

You can examine read activity from the cache via the performance counters or system variables listed in Table 8-9.

Table 8-9 System Variables for Examining Read Activity from the Cache

| Performance Counter (frequency) | System Variable (count) | Description |
| --- | --- | --- |
| Cache: Copy Read Hits % | (CcCopyReadWait + CcCopyReadNoWait) / (CcCopyReadWait + CcCopyReadNoWait) + (CcCopyReadWaitMiss + CcCopyReadNoWaitMiss) | Percentage of copy reads to parts of files that were in the cache (A copy read can still generate paging I/O—the Memory: Cache Faults/Sec counter reports page fault activity for the system working set but includes both hard and soft page faults, so the counter still doesn’t indicate actual paging I/O caused by cache faults.) |
| Cache: Copy Reads/Sec | CcCopyReadWait + CcCopyReadNoWait | Total copy reads from the cache |
| Cache: Synch Copy Reads/Sec | CcCopyReadWait | Synchronous copy reads from the cache |
| Cache: Async Copy Reads/Sec | CcCopyReadNoWait | Asynchronous copy reads from the cache |

## Caching with the Mapping and Pinning Interfaces

Just as user applications read and write data in files on a disk, file system drivers need to read and write the data that describes the files themselves (the metadata, or volume structure data). However, since the file system drivers run in kernel mode, they could, if the cache manager were properly informed, modify data directly in the system cache. To permit this optimization, the cache manager provides the functions shown in Table 8-10 on the following page. These functions permit the file system drivers to find where in virtual memory the file system metadata resides, thus allowing direct modification without the use of intermediary buffers.

If a file system driver needs to read file system metadata in the cache, it calls the cache manager's mapping interface to obtain the virtual address of the desired data. The cache manager touches all the requested pages to bring them into memory and then returns control to the file system driver. The file system driver can then access the data directly.

Table 8-10 Functions for Finding Metadata Locations

| Function | Description |
| --- | --- |
| CcMapData | Maps the byte range for read access |
| CcPinRead | Maps the byte range for read/write access |
| CcPreparePinWrite | Prepares a page to be written to |
| CcPinMappedData | Pins a previously mapped buffer |
| CcSetDirtyPinnedData | Notifies the cache manager that the data has been modified |
| CcUnpinData | Releases the pages so that they can be removed from memory |

If the file system driver needs to modify cache pages, it calls the cache manager's pinning services, which keep the pages being modified in memory. The pages are not actually locked into memory (such as when a device driver locks pages for direct memory access transfers). Instead, the memory manager's mapped page writer (explained in Chapter 5) sees that these pages are pinned and doesn't write the pages to disk until they are unpinned (released) by the file system driver. When the pages are released, the cache manager flushes any changes to disk and releases the cache view that the metadata occupied.

The mapping and pinning interfaces solve one thorny problem of implementing a file system: buffer management. Without directly manipulating cached metadata, a file system must predict the maximum number of buffers it will need when updating a volume's structure. By allowing the file system to access and update its metadata directly in the cache, the cache manager eliminates the need for buffers, simply updating the volume structure in the virtual memory provided by the memory manager. The only limitation the file system encounters is the amount of available memory.

You can examine pinning and mapping activity in the cache via the performance counters or system variables listed in Table 8-11.

## Caching with the Direct Memory Access Interfaces

In addition to the mapping and pinning interfaces used to access metadata directly in the cache, the cache manager provides a third interface to cached data: direct memory access (DMA). These DMA functions are used to read from or write to cache pages without intervening buffers, such as when a network file system is doing a transfer over the network.

Table 8-11 System Variables for Examining Pinning and Mapping Activity

| Performance Counter (frequency) | System Variable (count) | Description |
| --- | --- | --- |
| Cache: Data Map Hits % | (CcMapDataWait + CcMap-DataNoWait)/(CcMapDataWait + CcMapDataNoWait)+(CcMapDataWaitMiss + CcMapDataNoWaitMiss) | Percentage of data maps to parts of files that were in the cache (A copy read can still generate paging I/O.) |
| Cache: Data Maps/Sec | CcMapDataWait + CcMapDataNoWait | Total data maps from the cache |
| Cache: Synch Data Maps/Sec | CcMapDataWait | Synchronous data maps from the cache |
| Cache: Async Data Maps/Sec | CcMapDataNoWait | Asynchronous data maps from the cache |
| Cache: Data Map Pins/Sec | CcPinMappedDataCount | Number of requests to pin mapped data |
| Cache: Pin Read Hits % | (CcPinReadWait + CcPin-ReadNoWait)/(CcPinRead-Wait + CcPinReadNoWait)+(CcPinReadWaitMiss + CcPinReadNoWaitMiss) | Percentage of pinned reads to parts of files that were in the cache (A copy read can still generate paging I/O.) |
| Cache: Pin Reads/Sec | CcPinReadWait + CcPinReadNoWait | Total pinned reads from the cache |
| Cache: Synch Pin Reads/Sec | CcPinReadWait | Synchronous pinned reads from the cache |
| Cache: Async Pin Reads/Sec | CcPinReadNoWait | Asynchronous pinned reads from the cache |

The DMA interface returns to the file system the physical addresses of cached user data (rather than the virtual addresses, which the mapping and pinning interfaces return), which can then be used to transfer data directly from physical memory to a network device. Although small amounts of data (1 KB to 2 KB) can use the usual buffer-based copying interfaces, for larger transfers, the DMA interface can result in significant performance improvements for a network server processing file requests from remote systems.

To describe these references to physical memory, a memory descriptor list (MDL) is used. (MDLs are described in Chapter 5.) The four separate functions described in Table 8-12 create the cache manager's DMA interface.

Table 8-12 Functions That Create the DMA Interface

| Function | Description |
| --- | --- |
| CcMdlRead | Returns an MDL describing the specified byte range |
| CcMdlReadComplete | Frees the MDL |
| CcMdlWrite | Returns an MDL describing a specified byte range (possibly containing zeros) |
| CcMdlWriteComplete | Frees the MDL and marks the range for writing |

You can examine MDL activity from the cache via the performance counters or system variables listed in Table 8-13.

Table 8-13 System Variables for Examining MDL Activity from the Cache

| Performance Counter (frequency) | System Variable (count) | Description |
| --- | --- | --- |
| Cache: MDL Read Hits % | (CcMdlReadWait + CcMdlReadNoWait) / (CcMdlReadWait + CcMdlReadNoWait) + (CcMdlReadWaitMiss + CcMdlReadNoWaitMiss) | Percentage of MDL reads to parts of files that were in the cache (References to pages satisfied by an MDL read can still generate paging I/O.) |
| Cache: MDL Reads/Sec | CcMdlReadWait + CcMdlReadNoWait | Total MDL reads from the cache |
| Cache: Synch MDL Reads/Sec | CcMdlReadWait | Synchronous MDL reads from the cache |
| Cache: Async MDL Reads/Sec | CcMdlReadNoWait | Asynchronous MDL reads from the cache |

## Write Throttling

Windows NT must determine whether the scheduled writes will affect system performance and then schedule any delayed writes. First it asks whether a certain number of bytes can be written right now without hurting performance and blocks that write if necessary. Then it sets up callback for automatically writing the bytes when writes are again permitted. Once it is notified of an impending write operation, the cache manager determines how many dirty pages are in the cache and how much physical memory is available. If few physical pages are free, the cache manager momentarily blocks the file system thread that is requesting to write data to the cache. The cache manager's lazy writer flushes some of the dirty pages to disk and then allows the blocked file system thread to continue. This write throttling prevents system performance from degrading because of a lack of memory when a file system or network server issues a large write operation.

Write throttling is also useful for network redirectors transmitting data over slow communication lines. For example, suppose a local process writes a large amount of data to a remote file system over a 1200-baud line. The data isn't written to the remote disk until the cache manager's lazy writer flushes the cache. If the redirector has accumulated lots of dirty pages that are flushed to disk at once, the recipient could receive a network time-out before the data transfer completes. By using the CcSetDirtyPageThreshold function, the cache manager allows network redirectors to set a limit on the number of dirty cache pages they can tolerate, thus preventing this scenario. By limiting the number of dirty pages, the redirector ensures that a cache flush operation won't cause a network time-out.

## Conclusion

The Windows NT cache manager provides a high-speed, intelligent mechanism for reducing disk I/O and increasing overall system throughput. By caching on the basis of virtual blocks, the Windows NT cache manager can perform intelligent read-ahead. By relying on the global memory manager's mapped file primitive to access file data, the cache manager can provide the special fast I/O mechanism to reduce the CPU time required for read and write operations and also leave all matters related to physical memory management to the single Windows NT global memory manager, thus reducing code duplication and increasing efficiency.