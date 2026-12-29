
# The I/O System

The Microsoft Windows NT I/O system is a component of the Windows NT executive and therefore resides in the file NTOSKRNL.EXE. It accepts I/O requests (from both user-mode and kernel-mode callers) and delivers them, in a different form, to I/O devices. Between the user-mode I/O functions and the actual I/O hardware lie several discrete system components, including file system drivers, filter drivers, and low-level device drivers. (Network device drivers are beyond the scope of this book.)

The design goals for the Windows NT I/O system included the following:

■ Make I/O processing fast on both single and multiprocessor systems

■ Protect shareable resources using the standard Windows NT security mechanisms (described in Chapter 6)

■ Meet the requirements for I/O services dictated by the Microsoft Win32, OS/2, and POSIX subsystems

■ Provide services to make device driver development as easy as possible and allow drivers to be written in a high-level language

\- Allow device drivers to be added or removed from the system dynamically

■ Provide support for multiple installable file systems, including the FAT, the CD-ROM file system (CDFS), and the Windows NT file system (NTFS)

■ Provide mapped file I/O capabilities for image activation, file caching, and application use

In this chapter, we'll first examine the structure and components of the I/O system and the various types of device drivers. We'll then look at the key data structures that describe devices, device drivers, and I/O requests. Finally, we'll go over the steps necessary to complete I/O requests as they move through the system.

NOTE This chapter does not contain enough information for you to write Windows NT device drivers. Its purpose is simply to explain the structure and key components of the I/O system, the types of device drivers, and the way I/O processing occurs. For details on writing device drivers, consult the Windows NT Device Driver Kit (DDK) documentation on MSDN Library (or on MSDN Online).

## I/O System Structure and Model

On Windows NT, programs perform I/O on virtual files. A virtual file refers to any source or destination for I/O that is treated as if it were a file (such as files, directories, pipes, and mailslots.) All data that is read or written is regarded as a simple stream of bytes directed to these virtual files. User-mode applications (whether they be Win32, POSIX, or OS/2) call documented functions, which in turn call internal I/O subsystem functions to read from a file, write to a file, and perform other operations. The I/O manager dynamically directs these virtual file requests to the appropriate device driver. Figure 7-1 illustrates this basic structure, along with the other key components that comprise the Windows NT I/O system.

The components shown in Figure 7-1 have the following roles:

The I/O subsystem API is the internal executive system services (such as NtReadFile and NtWriteFile) that subsystem DLLs call to implement a subsystem's documented I/O functions.

■ The I/O manager is responsible for driving the processing of I/O requests.

\- Kernel-mode device drivers translate I/O requests into specific control requests to hardware devices.

■ Kernel-mode device drivers translate I/O requests into specific control requests to hardware devices.

![](images/page_352_image_1.webp)

## Figure 7-1

I/O system structure

■ Driver support routines are called by device drivers to accomplish their I/O requests.

Hardware abstraction layer (HAL) I/O access routines insulate device drivers from variations in the hardware platform, allowing them to be binary portable across a given architecture family and source portable across the hardware architectures that Windows NT supports.

In the following sections, we'll be looking at some of these components more closely, examining the I/O manager in more detail, reviewing the basic I/O services visible in the Win32 API, and covering the various types of device drivers and the key I/O system data structures.

## Windows NT 5.0

NOTE Windows NT 5.0 introduces some major changes to the I/O system and device driver architecture, namely Plug and Play and power management. Driver initialization is quite different in the Plug and Play world. For a brief review of these new features, see Chapter 10. For a detailed description of how the I/O system will be enhanced, refer to the Windows NT 5.0 DDK documentation.

## I/O Manager

The I/O manager defines the orderly framework, or model, within which I/O requests are delivered to device drivers. The I/O system is packet driven. Most I/O requests are represented by an I/O request packet (IRP), which travels from one I/O system component to another. (As you'll discover on page 330, fast I/O is the exception; it doesn't use IRPs.) An IRP is a data structure that controls how the I/O operation is processed at each stage. (You'll find more information about IRPs on page 348.)

The I/O manager creates an IRP that represents each I/O operation, passing the IRP to the correct driver and disposing of the packet when the I/O operation is complete. In contrast, a driver receives an IRP, performs the operation the IRP specifies, and either passes the IRP back to the I/O manager for completion or on to another driver (via the I/O manager) for further processing.

In addition to creating and disposing of IRPs, the I/O manager supplies code that is common to different drivers and that the drivers call to carry out their I/O processing. By consolidating common tasks in the I/O manager, individual drivers become simpler and more compact. For example, the I/O manager provides a function that allows one driver to call other drivers. It also manages buffers for I/O requests, provides time-out support for drivers, and records which installable file systems are loaded into the operating system. These support routines are documented in the DDK.

The I/O manager also provides flexible I/O services that allow environment subsystems, such as Win32 and POSIX, to implement their respective I/O functions. These services include sophisticated services for asynchronous I/O that allow developers to build scalable high-performance server applications.

The uniform, modular interface that drivers present allows the I/O manager to call any driver without requiring any special knowledge of its structure or internal details. Drivers can also call each other (via the I/O manager) to achieve layered, independent processing of an I/O request.

## I/O Functions

Besides the normal open, close, read, and write functions, the Windows NT I/O system provides several advanced features, such as asynchronous I/O and mapped files.

NOTE Many other file-related and I/O-related functions in the Win32 API, such as LockFile (byte range locking), CopyFile and MoveFile (high-performance file copying), CancelIo, FlushFileBuffers, directory manipulation, and file search functions are not detailed in this chapter. For a complete list of the Win32 file and I/O functions available in the Win32 API, see the section "Files and I/O" in the Platform SDK documentation.

## Asynchronous I/O

Most I/O operations that applications issue are synchronous; that is, the device performs the data transfer and returns a status code when the I/O is complete. The program can then access the transferred data immediately. When used in their simplest form, the Win32 ReadFile and WriteFile functions are executed synchronously. They complete an I/O operation before returning control to the caller.

Asynchronous I/O allows an application to issue an I/O request and then continue executing while the device transfers the data. This type of I/O can improve an application's throughput because it allows the application to continue with other work while an I/O operation is in progress. To use asynchronous I/O, you must specify the FILE\_FLAG\_OVERLAPPED flag on the Win32 CreateFile function. Of course, after issuing asynchronous I/O operations, the thread must be careful not to access any data from the I/O operation until the device driver has finished the data transfer. The thread must synchronize its execution with the completion of the I/O request by waiting on a handle to some synchronization object (whether that is an event object, an I/O completion port, or the file object itself) that will be signaled when the I/O is complete. (For information on how to use these objects, see the Platform SDK documentation.)

Regardless of the type of I/O request, internally I/O operations represented by IRPs are performed asynchronously; that is, once an I/O request has been initiated, the device driver returns to the I/O system. Whether or not the I/O system returns to the caller depends on whether the file was opened for asynchronous I/O. Figure 7-2 illustrates the flow of control when a read operation is initiated. Notice that the wait is done in kernel mode by the NtReadFile function depending on the overlapped flag in the file object.

![](images/page_355_image_1.webp)

Figure 7-2 Control flow for an I/O operation

You can test the status of a pending asynchronous I/O with the Win32 HasOverlappedIoCompleted function. If you're using I/O completion ports, you can use the GetQueuedCompletionStatus function.

## Fast I/O

Fast I/O is a special mechanism that allows the I/O system to bypass generating an IRP and instead go directly to the file system driver or cache manager to complete an I/O request. (Fast I/O is described in detail in Chapter 8.)

## Mapped File I/O and File Caching

Mapped file I/O is an important feature of the I/O system, one that the I/O system and the memory manager produce jointly. (See Chapter 5 for details on how mapped files are implemented.) Mapped file I/O refers to the ability to view a file residing on disk as part of a process's virtual memory. A program can access the file as a large array without buffering data or performing disk I/O. The program accesses memory, and the memory manager uses its paging mechanism to load the correct page from the disk file. If the application writes to its virtual address space, the memory manager writes the changes back to the file as part of normal paging.

Mapped file I/O is available to user mode through the Win32 CreateFileMapping and MapViewOfFile functions. Within the operating system, mapped file I/O is used for important operations such as file caching and image activation (loading and running executable programs). The other major consumer of mapped file I/O is the cache manager. File systems use the cache manager to map file data in virtual memory to provide better response time for I/O-bound programs. As the caller uses the file, the memory manager brings accessed pages into memory. Whereas most caching systems allocate a fixed number of bytes for caching files in memory, the Windows NT cache grows or shrinks depending on how much memory is available. This size variability is possible because the cache manager relies on the memory manager to automatically expand (or shrink) the size of the cache, using the normal working set mechanisms explained in Chapter 5. By taking advantage of the memory manager's paging system, the cache manager avoids duplicating the work that the memory manager already performs. (The workings of the cache manager are explained in detail in Chapter 8.)

## Scatter/Gather I/O

Windows NT also supports a special kind of high-performance I/O that is called scatter/gather, available via the Win32 ReadFileScatter and WriteFileScatter functions. These functions allow an application to issue a single read or write from more than one buffer in virtual memory to a contiguous area of a file on disk. To use scatter/gather I/O, the file must be opened for noncached I/O, the user buffers being used have to be page-aligned, and the I/Os must be asynchronous (overlapped).

## Device Drivers

Windows NT supports several types of device drivers. Figure 7-3 shows the relationship between the Win32 I/O functions and the three main categories of device drivers.

![](images/page_357_image_3.webp)

Figure 7-3 Types of device drivers

\- Virtual device drivers (VDDs) are used to emulate 16-bit MS-DOS applications. They trap what an MS-DOS application thinks are references to I/O ports and translates them into native Win32 I/O functions. Because Windows NT is a fully protected operating system, user-mode MS-DOS applications can't access hardware directly and thus must go through a real kernel-mode device driver.

■ Win32 subsystem display drivers and printer drivers translate device-independent graphics (GDI) requests into device-specific requests. These drivers are collectively called kernel-mode graphics drivers. Display drivers are paired with a video miniport driver to complete video display support. Each video miniport driver provides hardware-level support for its associated display driver.

■ Kernel-mode device drivers are the only type of driver that can directly control and access hardware devices.

In this chapter, the focus is on kernel-mode device drivers. For more information on VDDs or graphics device drivers, consult the DDK documentation.

There are several types of kernel-mode device drivers:

\- Low-level hardware device drivers directly control and access hardware devices.

■ Class drivers implement the I/O processing for a particular class of devices, such as disk, tape, or CD-ROM.

■ Port drivers implement the processing of an I/O request specific to a type of I/O port, such as SCSI.

■ Miniport drivers map a generic I/O request to a type of port into a adapter type, such as a specific SCSI adapter.

\- File system drivers accept I/O requests to files and satisfy the requests by issuing their own, more explicit, requests to physical device drivers.

\- File system filter drivers intercept I/O requests, perform additional processing, and pass them on to lower-level drivers. Examples include FTDISK.SYS (the fault-tolerant disk driver).

Figure 7-4 on the following page shows the relationships among the various types of kernel-mode device drivers.

NOTE File system drivers are not currently documented in the DDK. However, an Installable File System Kit that contains the header file needed to build file systems as well as sample source code for several local and network file system drivers is available from Microsoft. For more information about this kit, visit http://www.microsoft.com/hwdev/ntifskit.

![](images/page_359_image_1.webp)

Figure 7-4

Driver structure

An example will help demonstrate how these device drivers work. A file system driver accepts a request to write data to a particular file. It translates the request into a request to write a certain number of bytes to the disk at a particular “logical” location. It then passes this request to a simple disk driver. The disk driver, in turn, translates the request into a cylinder/track/sector location on the disk and manipulates the disk heads to retrieve the data. This layering is illustrated in Figure 7-5.

This figure illustrates the division of labor between two layered drivers. The I/O manager receives a write request that is relative to the beginning of a particular file. The I/O manager passes the request to the file system driver, which translates the write operation from a file-relative operation to a starting location (a sector boundary on the disk) and a number of bytes to read. The file system driver calls the I/O manager to pass the request to the disk driver, which translates the request to a physical disk location and transfers the data.

![](images/page_360_image_1.webp)

④ Call driver to write data at disk-relative byte offset

⑤ Translate disk-relative byte offset into physical location, and transfer data

Figure 7-5

Layering a file system driver and a disk driver

Because all drivers—both device drivers and file system drivers—present the same framework to the operating system, another driver can easily be inserted into the hierarchy without altering the existing drivers or the I/O system. For example, several disks can be made to seem like a very large single disk by adding a driver. Such a driver actually exists in Windows NT to provide fault-tolerant disk support. This logical, multivolume driver is located between the file system and the disk drivers, as shown in Figure 7-6.

Figure 7-6

Adding a layered driver

![](images/page_362_image_1.webp)

## EXPERIMENT: Viewing the Loaded Driver List

Although you can see which drivers have been loaded by going to the Control Panel Devices applet, you won't be able to see the driver names there. To display the list of loaded kernel-mode drivers, you'll need to use the Drivers utility in the Windows NT Resource Kit or the Pstat utility (shipped in the Windows NT Resource Kit and also available in the \support\debug directory on a Windows NT CD-ROM). Pstat lists the drivers at the end of its display. (It first lists all the processes and threads in the system.) The only difference in the output of the two utilities is that Pstat shows the load address of the driver in system address space. The following output is from Pstat:

## C:\>pstat

∴ (Process and thread list display not shown)

| ModuleName | Load Addr | Code | Data | Paged |  |  | LinkDate |  |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ntoskrnl.exe | 80100000 | 282816 | 42112 | 435392 | Sat | May | 10 21:11:27 | 1997 |
| hal.dll | 80001000 | 24992 | 4224 | 9920 | Mon | Mar | 10 13:40:06 | 1997 |
| atapi.sys | 80012000 | 20736 | 1088 | 0 | Thu | Apr | 10 12:06:59 | 1997 |
| SCSIPORT.SYS | 801db000 | 9824 | 32 | 15552 | Mon | Mar | 10 13:42:27 | 1997 |
| cpq32fs2.sys | 801e3000 | 62080 | 288 | 0 | Mon | Aug | 12 23:19:00 | 1996 |
| Disk.sys | 80018000 | 3328 | 0 | 7072 | Thu | Apr | 24 19:27:46 | 1997 |
| CLASS2.SYS | 8001c000 | 7040 | 0 | 1632 | Thu | Apr | 24 19:23:43 | 1997 |
| Ntfs.sys | 801f3000 | 68160 | 5408 | 269632 | Thu | Apr | 17 19:02:31 | 1997 |
| Floppy.SYS | f8e98000 | 1088 | 672 | 7968 | Tue | Jul | 16 21:31:09 | 1996 |
| Cdrom.SYS | f8ea8000 | 12608 | 32 | 3072 | Tue | Jul | 16 21:31:29 | 1996 |
| Fs_Rec.SYS | f910a000 | 64 | 0 | 2912 | Mon | Mar | 10 13:51:19 | 1997 |
| Null.SYS | f91ce000 | 0 | 0 | 288 | Tue | Jul | 16 21:31:21 | 1996 |
| VIDEOPRT.SYS | f8ef0000 | 2080 | 128 | 11296 | Mon | Mar | 10 13:41:37 | 1997 |
| mga64.sys | fe4ce000 | 1920 | 68768 | 30112 | Tue | Aug | 27 06:26:50 | 1996 |
| vga.sys | f90a8000 | 128 | 32 | 10784 | Tue | Jul | 16 21:30:37 | 1996 |

(Partial display)

If you're looking at a crash dump (or live system) with the kernel debugger, you can get a similar display with the kernel debugger !driver command.

## Structure of a Driver

The I/O system drives the execution of device drivers. Device drivers consist of a set of routines that are called to process the various stages of an I/O request. Figure 7-7 illustrates the key driver-function routines.

![](images/page_363_image_3.webp)

Figure 7-7 Primary device driver routines

These five main device driver routines are shown in Figure 7-7:

An initialization routine The I/O manager executes a driver's initialization routine when it loads the driver into the operating system. The routine creates system objects that the I/O manager uses to recognize and access the driver.

A set of dispatch routines Dispatch routines are the main functions that a device driver provides. Some examples are open, close, read, and write and any other capabilities the device, file system, or network supports. When called on to perform an I/O operation, the I/O manager generates an IRP and calls a driver through one of the driver's dispatch routines.

A start I/O routine The driver can use a start I/O routine to initiate a data transfer to or from a device.

An interrupt service routine (ISR) When a device interrupts, the kernel's interrupt dispatcher transfers control to this routine. In the Windows NT I/O model, ISRs run at a high device interrupt request level (IRQL), so they perform as little work as possible to avoid blocking lower-level interrupts unnecessarily. An ISR queues a deferred procedure call (DPC), which runs at a lower IRQL, to execute the remainder of interrupt processing. (Only drivers for interrupt-driven devices have ISRs; a file system, for example, doesn't have one.)

An interrupt-servicing DPC routine A DPC routine performs most of the work involved in handling a device interrupt after the ISR executes. The DPC routine executes at an IRQL that is lower than that of the ISR to avoid blocking other interrupts unnecessarily. A DPC routine initiates I/O completion and starts the next queued I/O operation on a device.

Although the following routines are not shown in Figure 7-7, they are found in many types of device drivers:

One or more completion routines A layered driver might have completion routines that will notify it when a lower-level driver finishes processing an IRP. For example, the I/O manager calls a file system's completion routine after a device driver finishes transferring data to or from a file. The completion routine notifies the file system about the operation's success, failure, or cancellation, and it allows the file system to perform cleanup operations.

A cancel I/O routine If an I/O operation can be cancelled, a driver can define one or more cancel I/O routines. The cancel routine that the I/O manager calls can vary depending on how far along the operation has progressed when it is cancelled. The IRP records that cancel I/O routines are active at any given time.

An unload routine An unload routine releases any system resources a driver is using so that the I/O manager can remove them from memory. A driver can be loaded and unloaded while the system is running.

A system shutdown notification routine This routine allows driver cleanup on system shutdown.

Error-logging routines When unexpected errors occur (for example, when a disk block goes bad), a driver's error-logging routines note the occurrence and notify the I/O manager. The I/O manager writes this information to an error log file.

## Synchronization

Drivers must synchronize their access to global driver data for two main reasons:

The execution of a driver can be preempted by higher-priority threads and time-slice (or quantum) expiration or interrupted by interrupts.

\- On multiprocessor systems, Windows NT can run driver code simultaneously on more than one processor.

Without synchronization, corruption could occur—for example, because device driver code running at a low IRQL when a caller initiates an I/O operation can be interrupted by a device interrupt, causing the device driver's ISR to execute while its own device driver is already running. If the device driver was modifying data that its ISR also modifies, such as device registers, heap storage, or static data, the data can become corrupted when the ISR executes. Figure 7-8 illustrates this problem.

To avoid this situation, a device driver written for Windows NT must synchronize its access to any data that the device driver shares with its ISR. Before attempting to update shared data, the device driver must lock out all other threads (or CPUs, in the case of a multiprocessor system) to prevent them from updating the same data structure.

![](images/page_365_image_7.webp)

Figure 7-8

Data corruption in a device driver

The Windows NT kernel provides special synchronization routines that device drivers must call when they access data that their ISRs also access. These kernel-synchronization routines keep the ISR from executing while the shared data is being accessed. On a single CPU system, these routines raise the IRQL to a specified level before updating a structure. On a multiprocessor system, however, since a driver can execute on two or more processors at once, this technique is not enough to block other accessors. Therefore, another mechanism, spinlocks, is used to lock a structure for exclusive access from a particular CPU. (Spinlocks are explained in the section “Kernel Synchronization” in Chapter 3.)

By now, you should realize that although ISRs require special attention, any data that a device driver uses is subject to being accessed by the same device driver running on another processor. Therefore, it is critical for device driver code to synchronize its use of any global or shared data (or any accesses to the physical device itself). If that data is used by the ISR, the device driver must use kernel-synchronization routines; otherwise, the device driver can use a kernel spinlock.

## Data Structures

Four primary data structures represent I/O requests: file objects, driver objects, device objects, and I/O request packets (IRPs).

Each of these structures is defined in the DDK header file \DDK\INC\NTDDK.H as well as in the DDK documentation. You can display each of them with the kernel debugger using the !file, !devobj, !drvobj, and !irp commands.

## File Objects

Files clearly fit the criteria for objects in Windows NT: they are system resources that threads in two or more user-mode processes can share; they can have names; they are protected by object-based security; and they support synchronization. Although most shared resources in Windows NT are memory-based resources, most of those that the I/O system manages are located on physical devices or are actual physical devices. Despite this difference, shared resources in the I/O system, like those in other components of the Windows NT executive, are manipulated as objects. (See Chapter 2 for a description of the object manager and Chapter 6 for information on object security.)

File objects provide a memory-based representation of shareable physical resources (except named pipes and mailslots, which are memory-based rather than physical resources). File objects also represent these resources in the Windows NT I/O system. Table 7-1 lists some of the file object's attributes. For specific field declarations and sizes, see the structure definition for FILE\_OBJECT in NTDDK.H.

Table 7-1 File Object Attributes

| Attribute | Purpose |
| --- | --- |
| Filename | Identifies the physical file that the file object refers to |
| Byte offset | Identifies the current location in the file (valid only for synchronous I/O) |
| Share mode | Indicates whether other callers can open the file for read, write, or delete operations while this caller is using it |
| Open mode | Indicates whether I/O will be synchronous or asynchronous, cached or noncached, sequential or random, and so on |
| Pointer to device object | Indicates the type of device on which the file resides |
| Pointer to the volume parameter block | Indicates the volume, or partition, that the file resides on |
| Pointer to section object pointers | Indicates a root structure that describes a mapped file |
| Pointer to private cache map | Identifies which parts of the file are cached by the cache manager and where they reside in the cache |

When a caller opens a file or a simple device, the I/O manager returns a handle to a file object. Figure 7-9 illustrates what occurs when a file is opened.

In this example, a C program calls the run-time library function fopen, which in turn calls the Win32 CreateFile function. The Win32 subsystem DLL (in this case, KERNEL32.DLL) then calls the native NtCreateFile function in NTDLL.DLL. The routine in NTDLL.DLL contains the appropriate instruction to cause a transition into kernel mode to the system service dispatcher, which then calls the real NtCreateFile routine in NTOSKRNL.EXE. (See Chapter 3 for more information about system service dispatching.)

Like other executive objects, file objects are protected by a security descriptor that contains an access control list (ACL). The I/O manager consults the security subsystem to determine whether the file's ACL allows the process to access the file in the way its thread is requesting. If it does, the object manager grants the access and associates the granted access rights with the file handle that it returns. If this thread or another thread in the process needs to perform additional operations not specified in the original request, the thread must open another handle, which prompts another security check. (See Chapter 6 for more information about object protection.)

![](images/page_368_image_1.webp)

Figure 7-9

Opening a file object

Because a file object is a memory-based representation of a shareable resource and not the resource itself, it is different from other executive objects. A file object contains only data that is unique to an object handle, whereas the file itself contains the data or text to be shared. Each time a thread opens a file handle, a new file object is created with a new set of handle-specific attributes. For example, the attribute byte offset refers to the location in the file at which the next read or write operation using that handle will occur. Each thread that opens a handle to a file has a private byte offset even though the underlying file is shared. A file object is also unique to a process, except when a process duplicates a file handle to another process or when a child process inherits a file handle from a parent process. In these situations, the two processes have separate handles that refer to the same file object.

Although a file handle might be unique to a process, the underlying physical resource is not. Therefore, as when using any shared resource, threads must synchronize their access to shareable files, file directories, or devices. If a thread is writing to a file, for example, it should specify exclusive write access when opening the file handle to prevent other threads from writing to the file at the same time. Alternatively, by using the Win32 LockFile function, it could lock portions of the file while writing to it.

## Driver Objects and Device Objects

When a thread opens a handle to a file object, the I/O manager must determine from the file object's name which driver (or drivers) it should call to process the request. Furthermore, the I/O manager must be able to locate this information the next time a thread uses the same file handle. The following system objects fill this need:

A driver object represents an individual driver in the system and records for the I/O manager the address of each of the driver's dispatch routines (entry points).

A device object represents a physical, logical, or virtual device on the system and describes its characteristics, such as the alignment it requires for buffers and the location of its device queue to hold incoming I/O request packets.

The I/O manager creates a driver object when a driver is loaded into the system, and it then calls the driver's initialization routine, which fills in the object with the driver's entry points. The initialization routine also creates one device object for each device to be operated by this driver. It hangs the device objects off the driver object, as shown in Figure 7-10.

When a file is opened, the filename includes the name of the device object on which the file resides. For example, the name \Device\Floppy0\myfile.dat refers to the file myfile.dat on the floppy disk drive A. The substring \Device-\Floppy0 is the name of the internal Windows NT device object representing that floppy disk drive. When opening myfile.dat, the I/O manager creates a file object and stores a pointer to the Floppy0 device object in the file object and then returns a file handle to the caller. Thereafter, when the caller uses the file handle, the I/O manager can find the Floppy0 device object directly. Keep in mind that internal Windows NT device names can't be used in Win32 applications—instead, the device name must appear in a special directory in the object manager's namespace, \?? (formerly named \DosDevices). This directory contains symbolic links to the real, internal Windows NT device names. Device drivers are responsible for creating links in this directory so that their devices will be accessible to Win32 applications. You can examine or even change these links programmatically with the Win32 QueryDosDevice and Define-DosDevice functions.

![](images/page_370_image_1.webp)

Figure 7-10 The driver object

![](images/page_371_image_1.webp)

## EXPERIMENT: Viewing Win32 Device Name to Windows NT Device Name Mappings

You can examine the symbolic links that define the Win32 device namespace with the Object Viewer utility in the Platform SDK (\mssdk\bin\winnt\winobj.exe). Run Winobj, and click on the \?? directoryz, as shown here:

![](images/page_371_image_4.webp)

Notice the symbolic links on the right. Try double clicking on the device c:. You should see something like this:

![](images/page_371_image_6.webp)

The C: is a symbolic link to the internal device named \Device\Harddisk0\Partition1, or the first logical partition on the first hard drive in the system. The com1 is a symbolic link to \Device\Serial0, and so forth. Try creating your own links with the Subst command at the command prompt.

As Figure 7-10 on page 345 illustrates, a device object points back to its driver object, which is how the I/O manager knows which driver routine to call when it receives an I/O request. It uses the device object to find the driver object representing the driver that services the device. It then indexes into the driver object using the function code supplied in the original request; each function code corresponds to a driver entry point.

A driver object often has multiple device objects associated with it. The list of device objects represents the physical, logical, and virtual devices that the driver controls. For example, each partition of a hard disk has a separate device object that contains partition-specific information. However, the same hard disk driver is used to access all partitions. When a driver is unloaded from the system, the I/O manager uses the queue of device objects to determine which devices will be affected by the removal of the driver.

Using objects to record information about drivers prevents the I/O manager from needing to know details about individual drivers. The I/O manager merely follows a pointer to locate a driver, which provides a layer of portability and allows new drivers to be loaded easily. Representing devices and drivers with different objects also makes it easy for the I/O system to assign drivers to control additional or different devices if the system configuration changes.

![](images/page_372_image_4.webp)

## EXPERIMENT: Displaying Driver and Device Objects

You can display driver and device objects with the kernel debugger !devobj and !drvobj commands. In the following example, a device object is displayed. The device object output contains the address of the corresponding driver object. Notice that the !drvobj command displays a small subset of the information contained in a driver object structure.

```txt
kd> !devobj ff671030
Device object is for:
  NamedPipe \FileSystem\Npfs  DriverObject ff672970
Current Irp 00000000 RefCount 91 Type 00000011 DevExt ff6710e8
Device queue is not busy.
kd> !drvobj ff672970
Driver object is for:
  \FileSystem\Npfs
Device Object list:
ff671030
```

## I/O Request Packet

The IRP is where the I/O system stores information it needs to process an I/O request. When a thread calls an I/O service, the I/O manager constructs an IRP to represent the operation as it progresses through the I/O system. The I/O manager stores a pointer to the caller's file object in the IRP.

Figure 7-11 shows the relationship between an IRP and the file, device, and driver objects described in the preceding sections. Although this example shows an I/O request to a single-layered device driver, most I/O operations are not this direct; they involve one or more layered drivers. This case will be shown later in this section.

![](images/page_373_image_4.webp)

Figure 7-11

Data structures involved in a single-layered driver I/O request

An IRP consists of two parts: a fixed portion (called a header) and one or more stack locations. The fixed portion contains information such as the type and size of the request, whether the request is synchronous or asynchronous, a pointer to a buffer for buffered I/O, and state information that changes as the request progresses. An IRP stack location contains a function code, function-specific parameters, and a pointer to the caller's file object.

While active, each IRP is stored in an IRP queue associated with the thread that requested the I/O. This arrangement allows the I/O system to find and free any outstanding IRPs if a thread terminates or is terminated with outstanding I/O requests. For more information on IRPs and the system routines that process them, see the DDK documentation.

![](images/page_374_image_3.webp)

## EXPERIMENT: Examining IRPs and the Thread IRP Queue

You can examine the pending IRPs for a thread with the !thread command in the kernel debugger. This command shows the address and basic information for each pending IRP, but not the details. If you want to display the detailed contents, you can do so with the !irp command. In the following example, a !process command has been issued, and it displays the threads in a process. One of the threads has an I/O pending, as indicated by the IRP shown in the thread IRP list. The address of the IRP is then fed to the !irp command. The I/O in this example is to a named pipe.

```txt
THREAD ffbbb020 Cid 46.2b Teb: 7ffdc000 Win32Thread: 00000000
WAIT: (UserRequest) UserMode Non-Alertable
        ffbbc400 NotificationEvent
        ffbbb6e4 NotificationEvent
    IRP List:
        ff6edb28: (0006,00b8) Flags: 00000800 Md1: 00000000
:
kd> !irp ff6edb28
Irp is active with 2 stacks 2 is current
No Mdl Thread ffbbb020: Irp stack trace.
cmd flg cl Device File Completion-Context
0 0 0 00000000 00000000 00000000-00000000
Args: 00000000 00000000 00000000 00000000
> d 0 1 ff671030 ffbbb688 00000000-00000000 pending
\FileSystem\Npfs
Args: 00000000 00000000 0011008 00000000
```

## I/O Processing

Now that we've covered the structure and types of drivers and the data structures that support them, let's look at how I/O requests flow through the system. I/O requests pass through several predictable stages of processing. The stages vary depending on whether the request is destined for a device operated by a single-layered driver or for a device reached through a multilayered driver. Because processing varies further depending on whether the caller specified synchronous or asynchronous I/O, let's first consider these two types of I/O.

## I/O Request to a Single-Layered Driver

This section traces a synchronous I/O request to a single-layered kernel-mode device driver. Handling a synchronous I/O to a single-layered driver consists of six steps:

1. The I/O request passes through a subsystem DLL.

2. The subsystem DLL calls the I/O manager's NtWriteFile service.

3. The I/O manager sends the request in the form of an IRP to the driver (a device driver, in this case).

4. The driver starts the I/O operation.

5. When the device completes the operation and interrupts the CPU, the device driver services the interrupt.

6. The I/O manager completes the I/O request.

These six steps are illustrated in Figure 7-12.

Now that we've seen how an I/O is initiated, let's take a closer look at interrupt processing and I/O completion.

## Servicing an Interrupt

After an I/O device completes a data transfer, it interrupts for service and the Windows NT kernel, I/O manager, and device driver are called into action. Figure 7-13 on page 352 illustrates the first phase of the process. (Chapter 3 describes the interrupt dispatching mechanism, including DPCs. I've included a brief summary here since DPCs are key to I/O processing.)

![](images/page_376_image_1.webp)

Figure 7-12

Queuing and completing a synchronous request

When a device interrupt occurs, the processor transfers control to the kernel trap handler, which indexes into its interrupt dispatch table to locate the ISR for the device. ISRs on Windows NT typically handle device interrupts in two steps. When an ISR is first invoked, it usually remains at device IRQL only long enough to capture the device status and then stop the device's interrupt. It then queues a DPC and exits, dismissing the interrupt. Later, when the DPC routine is called, the device finishes processing the interrupt. When that's done, the device calls the I/O manager to complete the I/O and dispose of the IRP. It might also start the next I/O request that is waiting in the device queue.

![](images/page_377_image_1.webp)

Figure 7-13

Servicing a device interrupt (phase 1)

The advantage of using a DPC to perform most of the device servicing is that any blocked interrupt whose priority lies between the device IRQL and the dispatch/DPC IRQL is allowed to occur before the lower-priority DPC processing occurs. Intermediate-level interrupts are thus serviced more promptly than they otherwise would be. This second phase of an I/O (the DPC processing) is illustrated in Figure 7-14.

![](images/page_378_image_1.webp)

Figure 7-14

Servicing a device interrupt (phase 2)

## Completing an I/O Request

After a device driver's DPC routine has executed, some work still remains before the I/O request can be considered finished. This third stage of I/O processing is called I/O completion, and what it entails varies with different I/O operations. For example, all the I/O services record the outcome of the operation in an I/O status block, a data structure supplied by the caller. Similarly, some services that perform buffered I/O require the I/O system to return data to the calling thread.

In both cases, the I/O system must copy some data that is stored in system memory into the caller's virtual address space. To gain access to the caller's virtual address space, the I/O manager must transfer the data "in the context of the caller's thread," that is, while the caller's thread is executing. It does so by queueing a kernel-mode asynchronous procedure call (APC) to the thread. This process is illustrated in Figure 7-15.

As explained in Chapter 3, APCs execute in the context of a particular thread, whereas a DPC executes in arbitrary thread context, meaning that the DPC routine can't touch the user-mode process address space. Remember too that DPCs have a higher software interrupt priority than APCs.

![](images/page_379_image_4.webp)

Figure 7-15

Completing an I/O request (phase 1)

The next time that thread begins to execute at low IRQL, the pending APC is delivered. The kernel transfers control to the I/O manager's APC routine, which copies the data (if any) and the return status into the original caller's address space, frees the IRP representing the I/O operation, and sets the caller's file handle (or caller-supplied event or I/O completion port) to the signaled state. The I/O is now considered complete. The original caller or any other threads that are waiting on the file (or other object) handle are released from their waiting state and readied for execution.

Figure 7-16 illustrates the second stage of I/O completion.

![](images/page_380_image_3.webp)

Figure 7-16

Completing an I/O request (phase 2)

A final note about I/O completion: the asynchronous I/O functions ReadFileEx and WriteFileEx allow a caller to supply a user-mode APC as a parameter. If the caller does so, the I/O manager queues this APC to the caller as the last step of I/O completion. This feature allows a caller to specify a subroutine to be called when an I/O request is complete. As explained in the Platform SDK documentation for these functions, user-mode APC completion routines execute in the context of the requesting thread and are delivered only when the thread enters an alertable wait state (such as calling the Win32 SleepEx, WaitFor-SingleObjectEx, or WaitForMultipleObjectsEx function).

## I/O Requests to Layered Drivers

The preceding section showed how an I/O request to a simple device controlled by a single device driver is handled. I/O processing for file-based devices or for requests to other layered drivers happens in much the same way. The major difference is, obviously, that one or more additional layers of processing are added to the model.

Figure 7-17 shows how an asynchronous I/O request travels through layered drivers. It uses an example of a disk controlled by a file system.

Once again, the I/O manager receives the request and creates an I/O request packet to represent it. This time, however, it delivers the packet to a file system driver. The file system driver exercises great control over the I/O operation at that point. Depending on the type of request the caller made, the file system can send the same IRP to the device driver or it can generate additional IRPs and send them separately to the device driver.

The file system is most likely to reuse an IRP if the request it receives translates into a single straightforward request to a device. For example, if an application issues a read request for the first 512 bytes in a file stored on a floppy disk, the FAT file system would simply call the disk driver, asking it to read one sector from the floppy disk, beginning at the file's starting location.

To accommodate its reuse by multiple drivers in a request to layered drivers, an IRP contains a series of IRP stack locations. These data areas, one for every driver that will be called, contain the information that each driver needs in order to execute its part of the request—for example, function code, parameters, and driver context information. As Figure 7-17 illustrates, additional stack locations are filled in as the IRP passes from one driver to the next. You can think of an IRP as being similar to a stack in the way data is added to it and removed from it during its lifetime. However, an IRP is not associated with any particular process, and its allocated size doesn't grow and shrink. The I/O manager allocates an IRP from nonpaged system memory at the beginning of the I/O operation.

![](images/page_382_image_1.webp)

Figure 7-17

Queuing an asynchronous request to layered drivers

After the disk driver finishes a data transfer, the disk interrupts and the I/O completes, as shown in Figure 7-18.

![](images/page_383_image_1.webp)

![](images/page_383_image_2.webp)

Figure 7-18

Completing a layered I/O request

As an alternative to reusing a single IRP, a file system can establish a group of associated IRPs that work in parallel on a single I/O request. For example, if the data to be read from a file is dispersed across the disk, the file system driver might create several IRPs, each of which reads some portion of the request from a different sector. This queueing is illustrated in Figure 7-19.

![](images/page_384_image_1.webp)

Figure 7-19

Queueing associated IRPs

The file system driver delivers the associated IRPs to the device driver, which queues them to the device. They are processed one at a time, and the file system driver keeps track of the returned data. When all the associated IRPs complete, the I/O system completes the original IRP and returns to the caller, as shown in Figure 7-20.

![](images/page_385_image_1.webp)

Figure 7-20

Completing associated IRPs

## Conclusion

The I/O system defines the model of I/O processing on Windows NT and performs functions that are common to or required by more than one driver. Its chief responsibility is to create IRPs representing I/O requests and to shepherd the packets through various drivers, returning results to the caller when an I/O is complete. The I/O manager locates various drivers and devices by using I/O system objects, including driver and device objects. Internally, the Windows NT I/O system operates asynchronously to achieve high performance and provides both synchronous and asynchronous I/O capabilities to user-mode applications.

Device drivers include not only traditional hardware device drivers but also file system, network, and layered filter drivers. All drivers have a common structure and communicate with one another and the I/O manager by using common mechanisms. The I/O system interfaces allow drivers to be written in a high-level language to lessen development time and to enhance their portability. Because drivers present a common structure to the operating system, they can be layered one on top of another to achieve modularity and reduce duplication between drivers. Also, all Windows NT device drivers should be designed to work correctly on multiprocessor systems.

In the next chapter, we'll look at the last core executive component examined in detail this book: the Windows NT cache manager.
