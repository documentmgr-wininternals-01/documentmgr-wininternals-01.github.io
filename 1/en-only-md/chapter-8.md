# CHAPTER EIGHT

# THE I/O SYSTEM

In his book, Fundamentals of Operating Systems, A.M. Lister wrote, “Traditionally, I/O is regarded as one of the more sordid areas of operating system design in that it is a field in which generalisation is difficult and ad hoc methods abound.”¹ Indeed, it is the sheer number and wildly different natures of I/O devices an operating system must support that creates the difficulty. The challenge facing an I/O system designer lies in creating a virtual interface to I/O devices that allows programmers to simply retrieve or store data without concern for the idiosyncrasies of individual devices.

An I/O system that can condense the vast array of devices into a single model must be comprehensive. It must accommodate the needs of existing devices, from a simple mouse to keyboards, printers, graphics display terminals, disk drives, CD-ROM drives, and even networks. It must consider future storage and input technologies as well. The NT I/O system, which provides a uniform, high-level interface for executive-level I/O operations, protects application programs from differences among physical devices. It also shields the rest of the operating system from the details of device manipulation and thus minimizes and isolates hardware-dependent code.

Darryl Havens, who has designed and implemented operating system components for more than 12 years, designed the I/O manager, which is the unifying component of the I/O system. I/O on Windows NT borrows some of its characteristics from other systems Darryl has worked on—in particular DEC's VAX/VMS and VAX ELN operating systems. Supporting Win32, OS/2, and POSIX also posed some requirements that influenced the I/O design.

The design goals for the I/O system include the following:

- Provide support for multiple installable file systems including the FAT file system; the high-performance file system (HPFS); the CD-ROM file system (CDFS); and the NT file system (NTFS), a new, fully recoverable file system.
- Provide services to make device-driver development as easy as possible yet workable on multiprocessor systems.
- Allow a system administrator to add drivers to the system or remove them from the system dynamically.
- Make I/O processing fast, yet allow drivers to be written in a high-level language.
- Provide mapped file I/O capabilities for image activation, file caching, and application use.

In addition to these specific goals, the I/O system must also fulfill the requirements of the operating system as a whole. For example, it must be portable; it must protect its shareable resources by using objects; it must provide capabilities to support Win32, OS/2, and POSIX I/O interfaces; and it must work correctly on multiprocessor systems.

This chapter first examines the structure and design features of the I/O system and then looks at how I/O requests are processed as they move through the system. It concludes by examining the layered model used to create drivers.

## 8.1 An Overview of NT I/O

The NT executive's I/O system is a collection of operating system code that accepts I/O requests from user-mode and kernel-mode processes and delivers them, in a different form, to I/O devices. Between the user-mode services and the mechanics of I/O hardware lie several discrete system components, including full-blown file systems, numerous device drivers, and one or more network transport drivers.

The overview of NT I/O begins by identifying the components of the I/O system and how they fit together. Following is a discussion that highlights the I/O system design: its use of objects, its uniform model for file system drivers and device drivers, its asynchronous operation, and its provisions for mapped file I/O.

## 8.1.1 I/O System Components

To understand the design of the NT I/O system, one must first become familiar with its various pieces. Figure 8-I provides a simplified view of the I/O system structure.

The I/O system is packet driven, which means that every I/O request is represented by an I/O request packet (IRP) as it travels from one I/O system component to another. An IRP is a data structure that controls how the I/O operation is processed at each stage along the way.

The component called the I/O manager defines an orderly framework—a model—within which I/O requests are delivered to file systems and device drivers. The I/O manager doesn't actually manage I/O processing. Its job is to create an IRP that represents each I/O operation, pass the IRP to the correct driver, and dispose of the packet when the I/O operation is complete. In contrast, a driver receives an IRP, performs the operation the IRP specifies, and either passes it back to the I/O manager for completion or passes it on to another driver (via the I/O manager) for further processing.

![](images/page_268_image_5.webp)

Figure 8-1. Parts of the I/O System

In the NT I/O system, the term driver takes on a broader meaning than the more common term device driver. File systems in NT are simply sophisticated “device” drivers that accept I/O requests to files and satisfy the requests by issuing their own, more explicit, requests to physical device drivers. File system drivers and device drivers communicate by passing IRPs.

In addition to creating and disposing of IRPs, the I/O manager supplies code that is common to different drivers and that the drivers call to carry out their I/O processing. By consolidating common tasks in the I/O manager, individual drivers become simpler and more compact. For example, the I/O manager provides a function that allows one driver to call other drivers. It also manages buffers for I/O requests, provides time-out support for drivers, and records which installable file systems are loaded into the operating system.

The I/O manager also provides flexible I/O facilities that allow environment subsystems, such as Win32 and POSIX, to implement their respective I/O APIs. The services that the I/O manager provides are rich in functionality so that they can support different user-mode I/O requirements.

## 8.1.2 Design Features

The structure of the NT I/O system is a result of both long-standing tradition and forward-looking goals. When creating a new operating system, backward compatibility is an important consideration. Unless one is creating a revolutionary new system with no history—a rare event—the system must be compatible with, or at least able to interoperate with, existing systems. Backward compatibility is a particularly prominent issue in an I/O system. Computer users generally upgrade software more frequently than they buy new hardware. Although a new operating system might require a user to add memory or disk storage, only rarely should it require the user to buy a new hard disk model or to upgrade a video monitor. This means that an I/O system must perpetually support outdated, and even antiquated, I/O devices.

Nevertheless, Windows NT is an operating system designed to run on state-of-the-art processors using 1990s technology. Shaping a hodgepodge of archaic I/O requirements into a coherent, unifying model was one of the challenges in designing the I/O system. Another challenge was to design a model that did not represent the lowest common denominator of outdated technology but that would provide for future needs and mesh with the rest of the operating system. The following sections introduce some of the defining characteristics of the NT I/O model.

## 8.1.2.1 NT Object Model

When it was originally developed, the UNIX operating system defined a new, simplified view of I/O. All data that is read or written is regarded as a simple stream of bytes directed to virtual files, which are represented by file descriptors. A virtual file refers to any source or destination for I/O that is treated as if it were a file. The operating system determines whether the “file” is a console terminal, a pipe, or a true file located on a disk, and it directs data to the proper location at runtime.

In Windows NT, programs also perform I/O on virtual files, manipulating them by using file handles. The concept of a file handle is not new, but within the NT executive, a file handle actually refers to an executive file object. All potential sources or destinations for I/O are represented by file objects. User-mode threads call native NT file object services to read from a file, write to a file, and perform other operations. The I/O manager dynamically directs these virtual file requests to real files, to file directories, to physical devices, to pipes, to networks, to mailslots, and to any destinations that are supported in the future.

As in other operating systems, an application opens a file by using a standard library function in a programming language such as C. Returned to the application, in one form or another however, is a handle to an NT executive file object. For example, when a Win32 application calls the fopen() function, the C runtime library calls the Win32 CreateFile() API routine, which in turn calls an NT I/O object service. The I/O manager opens a file object and returns an object handle to the C runtime library, which returns it to the application program, as shown in Figure 8-2 on the following page.

The sources and destinations for I/O take the form of objects because they fit the criteria for objects in Windows NT: They are system resources that can be shared by threads in two or more user-mode processes. File objects, like other objects, have hierarchical names, are protected by object-based security, support synchronization, and are manipulated by object services.

When opening a file, a user supplies the file's name and the type of access required—usually read, write, append, or delete access. The request passes to an environment subsystem (or DLL), which calls an NT system service. This launches an object name lookup in the object manager. As described in Chapter 3, the object manager begins searching its object namespace and then turns over control to the I/O manager to find the file object.

Like other executive objects, file objects are protected by a security descriptor that contains an access control list (ACL). When a thread opens a file, the I/O manager consults the security subsystem to determine whether the file's ACL allows the process to access the file in the way its thread is requesting. If so, the object manager grants the access and associates the granted access rights with the file handle that it returns. If this thread or another thread in the process needs to perform additional operations not specified in the original request, it must open another handle, which prompts another security check. (See Chapter 3, “The Object Manager and Object Security,” for more information about object protection.)

![](images/page_271_image_1.webp)

Figure 8-2. Opening a File Object

File objects are also used for synchronization. After issuing an I/O request, a thread can wait on a file handle to synchronize its execution with the disk drive or other device's completion of the data transfer. This synchronization capability is related to another important feature of the I/O system—asynchronous I/O operations.

## 8.1.2.2 Uniform Driver Model

A second characteristic of the I/O system is the uniform structure of its drivers and its broad definition of what constitutes a driver. In the NT executive, a device driver and a file system are built in the same way and present an identical face to the rest of the operating system. Furthermore, named pipes and network redirectors (software that directs file requests over various networks) are viewed as “file systems” and are implemented as file system drivers. Each driver is a self-contained component that can be added to or removed from the operating system dynamically.

The I/O manager defines a model around which drivers are constructed. The chief characteristics of the driver model include the following:

\- Drivers are portable and are written in a high-level language. They are designed to require few or no changes from one processor architecture to another. Top-level drivers, such as file systems, require no changes at all.

\- I/O operations are packet driven, organized around the transmission of IRPs from one driver to another. IRPs can be reused as they pass through various layers of the I/O system.

The I/O system can dynamically assign drivers to control additional or different devices if the system configuration changes.

\- Drivers must synchronize their access to global driver data. The execution of a driver can be preempted by higher-priority threads or can be interrupted by high-priority interrupts. This fact, as well as NT's ability to run driver code simultaneously on more than one processor in a multiprocessor computer, requires careful attention to synchronization.

\- Drivers should recover gracefully after a power failure and restart interrupted I/O operations.$^{2}$

The uniform, modular interface that drivers present allows the I/O manager to call any driver “blindly,” without requiring any special knowledge of its structure or internal details. Drivers can also call each other (via the I/O manager) to achieve layered, independent processing of an I/O request. Consider the following example. A file system accepts a request to read characters from a particular file. It translates the request into a request to begin reading from the disk at a particular “logical” location and continue reading for a certain number of bytes. It passes this request to a simple disk driver. The disk driver, in turn, translates the request into a cylinder/track/sector location on the disk and manipulates the disk heads to retrieve the data. The ability to layer drivers one on top of another in this way allows drivers to be modular and increases the reusability of driver code.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. This feature is not expected to appear in NT's first-release drivers but will be added in a subsequent release.</span></small>

The layered I/O model can accommodate an arbitrary number of drivers. With a single-layered driver, an I/O request passes to the I/O manager and then to the device driver, which communicates directly with the device, as shown in Figure 8-3.

![](images/page_273_image_3.webp)

Figure 8-3. I/O to a Single-Layered Driver

Figure 8-4 shows an example of a multilayered driver, in which a request passes through two or more drivers during its processing. In this example, the two layers are a file system driver and a device driver. Note that a higher-level driver does not call a lower-level driver directly; instead, it calls the I/O manager, which calls the lower-level driver.

Multilayered drivers are more common than single-layered drivers, although some simple, byte-oriented devices, such as serial or parallel devices, can be accessed using a single-layered device driver.

Mass-storage devices are always accessed using multilayered drivers. A request first passes through a file system driver and then through a device driver. More complicated sets of layered drivers can also be constructed. For example, a computer might have multiple devices, such as disk or tape drives, attached to a SCSI (“scuzzy,” which stands for Small Computer System Interface) bus. An I/O request to such a disk drive would travel through the following drivers:

![](images/page_274_image_1.webp)

Figure 8-4. I/O to a Multilayered Driver

A file system driver

A disk class driver that issues SCSI requests

A SCSI port driver that sends the requests to the disk using the SCSI bus protocol

Each of these drivers is modular so that all can be used in other configurations as well.

## 8.1.2.3 Asynchronous Operation

A third feature of the NT I/O system is its asynchronous nature. Asynchronous I/O is defined most easily by first describing its opposite: synchronous I/O. Most programmers are familiar with synchronous I/O. You call an I/O service; a device completes the data transfer and then returns a status code to your program; the program can access the transferred data immediately. When used in their simplest form, the Win32 ReadFile() and WriteFile() API routines, for example, are executed synchronously. They complete an I/O operation before returning control to the caller, as illustrated in Figure 8-5 on the following page.

Synchronous I/O is standard on most operating systems and is adequate in many circumstances. However, modern processors are incredibly fast—much faster than most I/O devices. While a device processes a single I/O request, the processor could execute thousands of lines of code. Ideally, an application should be able to use the processor while a device is transferring data. For this reason, the NT I/O manager also provides asynchronous I/O capabilities. A subsystem elects to use either synchronous or asynchronous I/O itself and, depending on how its API operates, it can provide either type of I/O to its client applications. The Win32 subsystem provides file-access API routines that can be executed either synchronously or asynchronously.

Asynchronous services allow an application to issue an I/O request and then continue executing while the device transfers the data, as shown in Figure 8-6.

Asynchronous I/O provides an important advantage over synchronous I/O: the potential for improving an application's execution speed. While the device is busy transferring data, the application continues with other work. For example, the application can write an image to the video screen while a device driver is filling a buffer with data from a disk file. To use asynchronous I/O, the thread must specify asynchronous I/O ("overlapped," in Win32 terminology) when it opens a handle. After issuing asynchronous I/O operations, the thread must be careful not to access any data from the I/O operation until the device driver has finished the data transfer. In other words, the thread must synchronize its execution with the completion of the I/O request by waiting on a handle, as shown in Figure 8-6.

![](images/page_275_image_4.webp)

Figure 8-5. Synchronous I/O

Approximately one-third of the native NT services the I/O manager provides to subsystems and DLLs are asynchronous by default. The asynchronous services are those likely to be lengthy operations or those of unpredictable length—for example, reading or writing a file or enumerating the contents of a file directory. A thread that calls these services must synchronize its execution with their completion. Alternatively, a caller can force all NT services to behave synchronously by specifying synchronous I/O when opening a file handle.

![](images/page_276_image_3.webp)

Figure 8-6. Asynchronous I/O

A distinction exists between how a service appears to behave to its caller and how the NT I/O system actually implements it. Although some services behave synchronously and some behave asynchronously, the I/O system works completely asynchronously—from interrupt processing to passing results back to user mode to starting I/O requests on a device. Working asynchronously gives the I/O system maximum flexibility to perform other tasks while the relatively slow devices transfer data. Asynchronous procedure calls (APCs), another feature of NT and Win32 asynchronous I/O, are described in Section 8.2.2.3.

## 8.1.2.4 Mapped File I/O and File Caching

Mapped file I/O is an important feature of the I/O system, one produced jointly by the I/O system and the virtual memory (VM) manager. Within the operating system, mapped file I/O is used for important functions such as file caching and image activation (loading and running executable programs). The VM manager also makes mapped file I/O available to user mode through native services. Environment subsystems can use the services to provide mapped file capabilities to client applications.

Mapped file I/O refers to the ability to view a file residing on disk as part of a process's virtual memory. A program can access the file as a large array without buffering data or performing disk I/O. The program accesses memory, and the VM manager uses its paging mechanism to load the correct page from the disk file. If the application writes to its virtual address space, the VM manager writes the changes back to the file as part of normal paging.

Applications that perform a lot of file I/O or that access portions of many different files can potentially speed their execution by using mapped I/O because writing to memory is much faster than writing to a device. Also, the VM manager optimizes its disk accesses, so mapped I/O allows applications to take advantage of its expertise.

A component of the I/O system called the cache manager uses mapped I/O to administer its memory-based cache. File systems and the Windows NT network server use the cache to place frequently accessed file data in memory in order to provide better response time for I/O-bound programs. While most caching systems allocate a fixed number of bytes for caching files in memory, the NT cache grows or shrinks depending on how much memory is available. When a thread opens and uses a file, the file system tells the cache manager to create an unnamed section object and maps the caller's file into it.$^{3}$ As the caller uses the file, the VM manager brings accessed pages into the section object from disk and flushes them back to disk during paging. The pager automatically expands the size of the cache (using normal working-set mechanisms) when plenty of memory is available and shrinks the cache when it needs free pages. By taking advantage of the VM manager's paging system, the cache manager avoids duplicating the work that the VM manager already performs.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">3. NT's cache thus consists of a series of section objects. The cache manager uses internal data structures to track the various section objects and to locate data in the cache.</span></small>

## 8.2 I/O Processing

The previous section described the NT I/O system from the exterior, focusing on its broad design features. The next step in understanding executive-level I/O is to tour the interior of the I/O system. Because IRPs do precisely that, this section “hitches a ride” with several IRPs as they travel through the system.

I/O requests pass through several predictable stages of processing. The stages vary depending on whether the request is destined for a device operated by a single-layered driver or a device reached through a multilayered driver. Processing varies further depending on whether the caller specified synchronous or asynchronous I/O.

Most I/O requests begin the same way. After opening a file handle, an application calls an I/O routine. The routine is ordinarily one supplied by a language library or an environment subsystem. A Win32 program, for example, can call the C function read() or it can call the Win32 ReadFile() API routine. In either case, the Win32 subsystem (or DLL) calls a native I/O system service.

Although environment subsystems can represent file handles in many different ways, most user-mode file handles have as their core an NT object handle. Files in NT are represented as objects, and the NT I/O system supplies object services to manipulate them. The following tour through the I/O system begins by describing NT file objects and native file object services. The second section describes what happens when the NT I/O system is invoked, using as an example a request to an interrupt-driven device controlled by a single-layered driver. The third section expands the discussion to multi-layered drivers and shows an I/O request passing through more than one driver before it is complete. The final section discusses programming issues surrounding the use of asynchronous I/O services.

## 8.2.1 File Objects

Although most shared resources in Windows NT are memory-based resources, most of those that the I/O system manages are either located on or are physical devices. Despite this difference, shared resources in the I/O system, like those in other components of the NT executive, are manipulated as objects.

Objects managed by the I/O system require special handling because the NT object manager doesn't know much about file system directory structures and knows even less about on-disk structure or the format of data stored on a tape. Because of these and other complications introduced by physical devices, one of the chief difficulties in creating the I/O system is to integrate it cleanly into the object system.

File objects are the intermediary. They provide a memory-based representation of shareable physical resources.$^{4}$ When a caller opens a file or a simple device, the I/O manager returns a handle to an NT file object. The NT object manager treats file objects like other objects until it needs to retrieve some information from a device or store information on a device, at which time the object manager calls the I/O manager for assistance in accessing the device. (See Chapter 3, “The Object Manager and Object Security,” for more information.) Figure 8-7 summarizes the contents of file objects and the services that operate on them (and consequently, on the open files or devices they represent). Table 8-I describes the attributes of the file object.

Because a file object is a memory-based representation of a shareable resource and not the resource itself, it is different from other executive objects. A file object contains only data that is unique to an object handle, whereas the file itself contains the data or text to be shared. Each time a thread opens a file handle, a new file object is created with a new set of handle-specific attributes. For example, the attribute byte offset refers to the location in the file where the next read or write operation using that handle will occur. Each thread that opens a handle to a file has a private byte offset even though the underlying file is shared. In fact, you can think of file object attributes as being specific to a single handle, as illustrated in Figure 8-8 on page 256.

Although a file handle is unique to a process, the underlying physical resource is not. $^{5}$  Therefore, as when using any shared resource, threads must synchronize their access to shareable files, file directories, or devices. If a thread is writing to a file, for example, it should specify exclusive write access when opening the file handle to prevent other threads from writing to the file at the same time. Alternatively, it could lock portions of the file while writing to it.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">4. A few shareable resources in the I/O system, such as named pipes and mailslots, are memory-based rather than physical resources. These resources are also represented by file objects in the NT I/O system.</span></small>

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">5. A file object is also unique to a process, except when a process duplicates a file handle to another process or when a child process inherits a file handle from a parent process. In these situations, the two processes have separate handles that refer to the same file object.</span></small>

| Object Type | File |
| --- | --- |
| Object Body Attributes | File nameDevice typeByte offsetShare modeOpen modeFile disposition |
| Services | Create fileOpen fileRead fileWrite fileQuery file informationSet file informationQuery extended attributesSet extended attributesLock byte rangeUnlock byte rangeCancel I/OFlush buffersQuery directory fileNotify caller when directory changesGet volume informationSet volume information |

Figure 8-7. File Object

| Attribute | Purpose |
| --- | --- |
| File name | Identifies the physical file that the file object refers to |
| Device type | Indicates the type of device on which the file resides |
| Byte offset | Identifies the current location in the file (valid only for synchronous I/O) |
| Share mode | Indicates whether other callers can open the file for read, write, or delete operations while this caller is using it |
| Open mode | Indicates whether I/O will be synchronous or asynchronous, cached or noncached, sequential or random, and so on |
| File disposition | Indicates whether to delete the file after closing it |

Table 8-1. File Object Attributes

![](images/page_281_image_1.webp)

Figure 8-8. Sharing a File

When a file handle refers to a physical file (as opposed to a device or pipe or other “file”), a thread can use the file handle to retrieve information that is stored either in the file object or in the file itself. Table 8-2 lists some of the information stored in a file (or a file directory, where appropriate) in addition to the data that resides in a file object. This information varies with different file systems. The NTFS and the HPFS define extended attributes as well.

| Attribute | Purpose |
| --- | --- |
| Time of creation | Indicates the date and time when the file was created |
| Time of last access | Indicates the date and time when the file was last read or written |
| Time of last write | Indicates the date and time when the file was last changed |
| Time of last time change | Indicates the date and time when the time was last changed |
| File characteristics | Indicates whether the file is a read-only file, a system file, a hidden file, an archive file, or a control file |
| Allocation size | Indicates the allocated size of the file in bytes |
| End of file | Marks the offset of the first free byte in the file |

Table 8-2. File Attributes

## 8.2.2 I/O Request to a Single-Layered Driver

The I/O manager's job is to accept an I/O request, use the supplied file handle to process the I/O request, and send the result back to the caller. To illustrate the processing of I/O requests in the NT executive, this section examines the path of an IRP into and out of the I/O system. In the first example that follows, a user-mode caller, such as an environment subsystem or a DLL, issues a synchronous request to a simple, interrupt-driven device. The device is controlled by a single-layered driver.

The processing of a synchronous request progresses in three stages:

1. The I/O manager sends the request in the form of an IRP to the driver (a device driver, in this case), and the driver starts the I/O operation.

2. The device completes the operation and interrupts, and the device driver services the interrupt.

3. The I/O manager completes the I/O request.

In the second example that follows, the user-mode caller issues an asynchronous I/O request. Processing an asynchronous request differs from processing a synchronous request primarily in one regard. The asynchronous call adds a step between steps 1 and 2, in which the I/O manager returns control to the caller. The caller can then continue with other work while steps 2 and 3 proceed, but it must synchronize with the completion of step 3 in order to know when the data has been transferred. The three stages of processing for both synchronous and asynchronous I/O requests are presented in detail in the following sections.

## 8.2.2.1 Queuing an I/O Request

To begin with a simple example, assume that an application synchronously writes a buffer of characters to a printer. The printer is attached to the computer's parallel port and is operated by a single-layered parallel port driver. (Ordinarily, printer requests are spooled to disk first, but for simplicity's sake, this example ignores that step.)

In Windows NT, the printer request first passes through an environment subsystem or DLL, which in turn calls the I/O manager's NtWriteFile() service. The first parameter of the NtWriteFile() service is a handle to a file object, which represents the destination of the I/O request. Because the destination is the parallel port, the subsystem must have previously opened a handle to the port (a virtual file known as \Device\Parallel0) and specified synchronous I/O.

The I/O manager creates an IRP in which it stores a pointer to the file object and a function code that tells the parallel port driver which operation to perform—a write operation in this case. The I/O manager locates the driver and then calls it, passing the IRP to the driver. Figure 8-9 illustrates the path the IRP takes from there.

In Figure 8-9, steps 1 through 3 represent the queuing of the synchronous I/O request. Step 5, servicing the interrupt, and step 6, completing the I/O request, are shown in abbreviated form to illustrate the flow of the IRP. They are described in more detail in subsequent sections.

An asynchronous I/O request proceeds in a slightly different fashion, as illustrated in Figure 8-10.

In Figure 8-10, the printer is busy with several requests waiting. The new request must wait its turn. The device driver places the IRP in a device-specific

![](images/page_283_image_5.webp)

Figure 8-9. Queuing and Completing a Synchronous Request

![](images/page_284_image_1.webp)

Figure 8-10. Queuing an Asynchronous Request

queue and immediately returns the status “I/O pending,” which filters back to the caller. The application (or subsystem) can continue its work while the printer plods along. For example, the application might prepare more data to print.$^{6}$ Because this is asynchronous I/O, the application thread must not overwrite the contents of the print buffer until the printer has completed the first I/O request. Therefore, before the thread refills the buffer with new data, it waits on the file handle it used when issuing the request. After the I/O operation is complete, the NT kernel sets the file handle to the signaled state, and the waiting thread continues executing, perhaps refilling the buffer.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">6. Asynchronous I/O requests return immediately to the caller even if there are no lRPs in the device queue.</span></small>

## 8.2.2.2 Servicing an Interrupt

The second stage of processing an I/O request directed to an interrupt-driven device is the servicing of the device's interrupt. After the I/O device completes a data transfer, it interrupts for service, and the device driver, the NT kernel, and the I/O manager are called into action. Figure 8-11 illustrates the first phase of the process. (The device driver is described in more detail in Section 8.3.1.)

![](images/page_285_image_4.webp)

Figure 8-11. Servicing a Device Interrupt (Phase 1)

When a device interrupt occurs, the processor that accepts the interrupt $^{7}$ transfers control to the kernel, which indexes into its interrupt dispatch table to locate the interrupt service routine (ISR) for the device. (Device drivers for interrupt-driven devices must supply an ISR, a driver routine that stops the device's interrupt and processes the interrupt request.)

Device interrupts are high-priority interrupts on most operating systems, and the operating system generally blocks lower-priority interrupts, or perhaps all interrupts, until the ISR finishes servicing the device. In Windows NT, however, ISRs handle device interrupts in two steps. Device interrupts occur at a high interrupt request level (IRQL), but the ISR remains at this level only long enough to stop the device's interrupt. The thread then lowers the processor's IRQL and completes interrupt processing. This technique ensures that software interrupts and lower-level device interrupts are blocked no longer than necessary.

NT device drivers use deferred procedure calls (DPCs), described in Chapter 7, to accomplish their two-level interrupt processing. For example, when a printer interrupt occurs, the ISR stops the interrupt immediately. Depending on the device, it can do this simply by reading a device status register. The ISR then saves any device state it will need later, queues a DPC, and exits. The DPC contains the rest of the code for processing the interrupt.

After the ISR exits, NT kernel code lowers the processor's IRQL to the level it was at before the interrupt occurred. As mentioned in Chapter 7, placing a DPC in one of the kernel's DPC queues causes a software interrupt to occur the next time the processor's IRQL drops below dispatch/DPC level. Figure 8-12 on the following page illustrates the second phase of interrupt servicing. (Figure 8-12 is a continuation of Figure 8-11.)

Like other interrupts, the DPC interrupt causes the kernel's interrupt dispatcher to gain control. The interrupt dispatcher handles this interrupt by calling the device driver's DPC routine. The printer's DPC routine might, among other things, start the next I/O request that is waiting in the printer queue and then record the status of the just-completed I/O operation. After finishing its work, the DPC calls the I/O manager to complete the I/O and dispose of the IRP.

The advantage of using a DPC to perform most of the device servicing is that any blocked interrupt whose priority lies between the device IRQL and the dispatch/DPC IRQL is allowed to occur before the lower-priority DPC interrupt occurs. Intermediate-level interrupts are thus serviced more promptly than they otherwise would be.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">7. Depending on the processor's architecture, software might or might not be able to control which processor actually accepts the interrupt.</span></small>

![](images/page_287_image_2.webp)

Figure 8-12. Servicing a Device Interrupt (Phase 2)

## 8.2.2.3 Completing an I/O Request

After a device driver's DPC routine has executed, some work remains before the I/O request can be considered finished. This third stage of I/O processing is called I/O completion, and what it entails varies with different I/O operations. For example, all the I/O services record the outcome of the operation in an I/O status block, a data structure supplied by the caller. Similarly, some services that perform buffered I/O require the I/O system to return data to the calling thread.

In both cases, the I/O system must copy some data that is stored in system memory into the caller's virtual address space. To gain access to the caller's virtual address space, the I/O manager must transfer the data “in the context of the caller's thread,” that is, while the caller's thread is executing. It does so by queuing a kernel-mode APC to the thread, as shown in Figure 8-13. (Figure 8-13 is a continuation of Figure 8-12.)

An APC bears some resemblance to a DPC, except that an APC must execute in the context of a particular thread, whereas a DPC can execute in any thread's context. Furthermore, both APCs and DPCs trigger software interrupts, but APC interrupts occur at a lower IRQL than do DPC interrupts.

System code (such as the I/O manager) queues a kernel-mode APC to a specific thread by calling a kernel routine. The next time that thread begins to execute at low IRQL, a software interrupt occurs. Figure 8-14 on the next page illustrates the second stage of I/O completion. (Figure 8-14 is a continuation of Figure 8-13.)

When the APC interrupt occurs, the kernel transfers control to the I/O manager's APC routine, which copies the data (if any) and the return status into the original caller's address space, deletes the IRP representing the I/O operation, and sets the caller's file handle (or caller-supplied event, as explained later) to the signaled state. The I/O is complete. The original caller

![](images/page_288_image_5.webp)

Figure 8-13. Completing an I/O Request (Phase 1)

![](images/page_289_image_1.webp)

Figure 8-14. Completing an I/O Request (Phase 2)

or any other threads that are waiting on the file handle (the handle to the parallel port in the original example) are released from their waiting state and resume execution.

A final note about I/O completion: The asynchronous I/O services allow a caller to supply a user-mode APC as a parameter. If the caller does so, the I/O manager queues this APC to the caller as the last step of I/O completion. This feature allows a caller to specify in advance an operation it wants to perform when an I/O request is complete. For example, a thread in an environment subsystem might perform a read operation on behalf of a client thread. The subsystem thread issues an asynchronous I/O request to read from a file and specifies a user-mode APC routine. It is then free to service other clients' requests. When the I/O is complete, the I/O manager queues the subsystem's APC back to the subsystem thread, and the processor interrupts the thread. The subsystem is thus prompted to execute the APC routine, which in this example sends the results of the read operation back to the client. The NT kernel then restores the subsystem thread's context, and the subsystem continues executing where it left off before it received the APC interrupt. (NT's user-mode APCs are made visible to Win32 programmers as "completion routines" in the ReadFileEx() and WriteFileEx() API routines.)

## 8.2.3 I/O Requests to Layered Drivers

The previous examples were based on I/O requests to a simple device controlled by a single device driver. I/O processing for file-based devices or for requests to other layered drivers is much the same. The major difference is, of course, that one or more additional layers of processing are added to the model. Figure 8-15 on the following page shows how an asynchronous I/O request travels through layered drivers. It uses an example of a disk controlled by a file system.

Once again, the I/O manager receives the request and creates an I/O request packet to represent it. This time, however, it delivers the packet to a file system driver. The file system driver exercises great control over the I/O operation at that point. Depending on the type of request the caller made, the file system can send the same IRP to the device driver, or it can generate additional I/O request packets and send them separately to the device driver.

The file system is most likely to reuse an IRP if the request it receives translates into a single straightforward request to a device. For example, if an application issues a read request for the first 512 bytes in a file stored on a floppy disk, the FAT file system would simply call the disk driver, asking it to read one sector from the floppy disk, beginning at the file's starting location.

To accommodate its reuse by multiple drivers in a request to layered drivers, an IRP contains a series of IRP stack locations, as shown in Figure 8-15. These data areas, one for every driver that will be called, contain the information that each driver needs in order to execute its part of the request—for example, function code, parameters, and driver context information. As Figure 8-15 illustrates, additional stack locations are filled in as the IRP passes from one driver to the next. You can think of an IRP as being similar to a stack in the way data is added to it and removed from it during its lifetime. However, an IRP is not associated with any particular process, and its allocated size does not grow and shrink. The I/O manager allocates an IRP from nonpaged system memory at the beginning of the I/O operation.

After the disk driver finishes a data transfer, the disk interrupts, and the I/O completes, as shown in Figure 8-16. (Figure 8-16 is a continuation of Figure 8-15.)

![](images/page_291_image_3.webp)

Figure 8-15. Queuing an Asynchronous Request to Layered Drivers

![](images/page_292_image_1.webp)

Figure 8-16. Completing a Layered I/O Request

As an alternative to reusing a single IRP, a file system can establish a group of associated IRPs that work in parallel on a single I/O request. For example, if the data to be read from a file is dispersed across the disk, the file system driver might create several IRPs, each of which reads some portion of the request from a different sector. Figure 8-17 on the next page illustrates.

![](images/page_293_image_1.webp)

Figure 8-17. Queuing Associated IRPs

The file system driver delivers the associated IRPs to the device driver, which queues them to the device. They are processed one at a time, and the file system driver keeps track of the returned data. When all the associated IRPs complete, the I/O system completes the original IRP and returns to the caller, as shown in Figure 8-18. (Figure 8-18 is a continuation of Figure 8-17.)

![](images/page_294_image_1.webp)

Figure 8-18. Completing Associated IRPs

## 8.2.4 Considerations in Using Asynchronous I/O

When calling NT I/O services, a developer must choose whether to call them synchronously or asynchronously. For fast operations, or for those of a predictable duration, using synchronous I/O is efficient, so the I/O system only supplies synchronous operation for those services. Asynchronous I/O is most beneficial for operations whose time to completion is either long or highly variable. For example, the number of files stored in a directory can greatly affect the speed of enumerating its files. Thus, the query directory file service is asynchronous by default, as are read file, write file, notify caller when directory changes, and several other services.

Asynchronous I/O can be characterized as requiring a little more programming in exchange for more control over I/O operations and a potentially large increase in efficiency. The thread using asynchronous I/O is not delayed during a data transfer. However, the thread must synchronize its use of any transferred data with the device's completion of the transfer.

When performing asynchronous I/O, user-mode code can use one of several executive objects to synchronize its continuation with the completion of the I/O transfer. File objects support synchronization, so the easiest way for a thread to synchronize is to wait on the file handle at some point after issuing an I/O request. When the data transfer is complete, the I/O manager sets the file handle to the signaled state, and the waiting thread continues executing.

Figure 8-19 illustrates a problem that can occur with this approach if the caller has more than one outstanding I/O request in progress. Suppose a native NT database server receives a client request to read a record from the database. While this operation is in progress, another client thread requests the server to read a record from the database. The server, which opened the database file only once, uses the same handle to refer to the opened file.

<table><tr><td></td><td>Server Thread 1</td><td>Server Thread 2</td><td>I/O Manager</td><td>Device</td></tr><tr><td colspan="5">Time</td></tr><tr><td></td><td>buffer1 = read(file_handle, record_3) wait(file_handle)</td><td></td><td></td><td></td></tr><tr><td></td><td>&lt;Thread 1 waits&gt;</td><td>buffer2 = read(file_handle, record_12) wait(file_handle)</td><td></td><td></td></tr><tr><td></td><td></td><td>&lt;Thread 2 waits&gt;</td><td></td><td>Perform buffer1 transfer</td></tr><tr><td></td><td></td><td></td><td>Complete I/O for buffer1 Set file_handle to signaled state</td><td></td></tr><tr><td></td><td>&lt;Wait is satisfied&gt;</td><td>&lt;Wait is satisfied&gt;</td><td></td><td></td></tr><tr><td></td><td>Return buffer1 data</td><td>Return buffer2 data</td><td></td><td></td></tr><tr><td></td><td></td><td></td><td></td><td>Perform buffer2 transfer</td></tr></table>

Figure 8-19. Erroneous Use of a File Handle

In this example, two threads issue I/O requests using the same file handle, and then both wait on the handle. As Figure 8-19 shows, one of the I/O operations completes. When it does, the I/O manager sets the file handle to the signaled state, which releases both threads from their wait operations, and they continue executing.

Unfortunately, due to the variability involved in scheduling threads on a processor and the fact that a thread can be preempted by another thread at any time, it is impossible to know which of the I/O operations actually completed. Asynchronous I/O requests do not necessarily finish in the order in which they are submitted. In Figure 8-19, only one data transfer is complete, but both threads return data to their clients. Therefore, one client receives erroneous data.

One solution to this problem is to avoid synchronizing with a file handle when more than one thread is issuing requests using the same handle. Instead, each thread can wait on separate executive event objects, using one for each I/O request. Appropriately, all the asynchronous NT I/O services allow the caller to supply a handle to an event object for this purpose. Alternatively, the caller can specify an APC that will execute a function after a particular I/O request completes (a function that returns data to the client, for example).

Another solution is to specify that all I/O services be performed synchronously (to ensure that only one I/O is in progress at a time). When the I/O manager performs synchronous I/O, it also serializes multiple I/O requests. That is, if two threads request I/O using the same file handle, the I/O manager ensures that the second thread stalls until the first thread's I/O operation is complete. (NT's OS/2 subsystem, which always serializes multiple I/O requests, uses this feature extensively.)

## 8.3 Layered Driver Model

The preceding sections focused primarily on the design features of the I/O system and the way in which an I/O request passes from one place to another during its processing. This section describes the structure of drivers, the relationship between the I/O manager and the drivers it calls, and how one driver communicates with another in the layered driver model. The section concludes with a discussion of two important system features that affect drivers and the people who develop them.

## 8.3.1 Structure of a Driver

A floppy disk drive, a hard disk drive attached to a SCSI bus, a graphics monitor, the FAT file system, and a network device are radically different I/O “devices,” but they are practically interchangeable to the I/O manager. Each NT driver has the following standard set (or subset) of components:

An initialization routine. The I/O manager executes a driver's initialization routine when it loads the driver into the operating system. The routine creates system objects that the I/O manager uses to recognize and access the driver.

A set of dispatch routines. Dispatch routines are the main functions that a device driver provides. Some examples are read or write functions and any other capabilities the device, file system, or network supports. When called on to perform an I/O operation, the I/O manager generates an IRP and calls a driver through one of the driver's dispatch routines.

A start I/O routine. The driver uses a start I/O routine to initiate a data transfer to or from a device.

An ISR. When a device interrupts, the kernel's interrupt dispatcher transfers control to this routine. In the NT I/O model, interrupt service routines run at a high IRQL, so they perform as little work as possible in order to avoid blocking lower-level interrupts unnecessarily. An ISR queues a DPC, which runs at a lower IRQL, to execute the remainder of interrupt processing. (Note that only drivers for interrupt-driven devices have ISRs. A file system, for example, doesn't have one.)

An interrupt-servicing DPC routine. A DPC routine performs most of the work involved in handling a device interrupt after the ISR executes. It executes at an IRQL that is lower than that of the ISR to avoid blocking other interrupts unnecessarily. A DPC routine initiates I/O completion and starts the next queued I/O operation on a device.

A completion routine. A layered driver can create a completion routine that will notify it when a lower-level driver finishes processing an IRP. For example, the I/O manager calls a file system's completion routine after a device driver finishes transferring data to or from a file. The completion routine notifies the file system about the operation's success, failure, or cancellation, and it allows the file system to perform cleanup operations.

A cancel I/O routine. If an I/O operation can be cancelled, a driver can define one or more cancel I/O routines. The cancel routine that the I/O manager calls can vary depending on how far along the operation has progressed when it is cancelled. The IRP records which cancel I/O routine is active at any given time.

An unload routine. The unload routine releases any system resources a driver is using so that the I/O manager can remove it from memory. A driver can be loaded and unloaded while the system is running.

Error logging routines. When unexpected errors occur (for example, when a disk block goes bad), a driver's error logging routines note the occurrence and notify the I/O manager. The I/O manager writes this information to an error log file.

In its simplest form, a device driver has an initialization routine that loads the driver into the system and an unload routine that removes it. It has one dispatch routine for each operation it supports (or one dispatch routine that handles all operations). Device drivers for interrupt-driven devices also have an optional routine that starts an I/O operation, an interrupt service routine that stops a device's interrupt, and a DPC routine to perform lower-priority interrupt processing. In addition, a high-level, layered driver usually has a completion routine.

## 8.3.2 Driver Object and Device Object

When a thread opens a handle to a file object, the I/O manager must determine from the file object's name which driver (or drivers) it should call to process the request. Furthermore, the I/O manager must be able to locate this information the next time a thread uses the same file handle. The following system objects fill this need:

A driver object, which represents an individual driver in the system and records for the I/O manager the address of each of the driver's dispatch routines (entry points).

A device object, which represents a physical, logical, or virtual device on the system and describes its characteristics, such as the alignment it requires for buffers and the location of its device queue to hold incoming I/O request packets.

The I/O manager creates a driver object when a driver is loaded into the system, and then it calls the driver's initialization routine, which fills in the object with the driver's entry points. The initialization routine also creates one device object for each device to be operated by this driver. It hangs the device objects off the driver object, as shown in Figure 8-20.

Recall from Chapter 3 that when a caller opens a handle to a file object, the caller supplies a filename. Within this name is the name of the device object on which the file resides. For example, the name \Device\Floppy0\myfile.dat refers to the file called myfile.dat on the floppy disk drive A. The substring \Device\Floppy0 is the name of the NT device object representing that floppy disk drive. When opening myfile.dat, the I/O manager creates a file object and stores a pointer to the Floppy0 device object in the file object and then returns a file handle to the caller. Thereafter, when the caller uses the file handle, the I/O manager can find the Floppy0 device object directly.

As Figure 8-20 illustrates, a device object points back to its driver object, which is how the I/O manager knows which driver routine to call when it receives an I/O request. It uses the device object to find the driver object representing the driver that services the device. It then indexes into the driver object using the function code supplied in the original request; each function code corresponds to a driver entry point.

![](images/page_299_image_4.webp)

Figure 8-20. Driver Object

A driver object often has multiple device objects associated with it. The list of device objects represents the physical, logical, and virtual devices that the driver controls. For example, each partition of a hard disk has a separate device object that contains partition-specific information. However, the same hard disk driver is used to access all partitions. When a driver is unloaded from the system, the I/O manager uses the queue of device objects to determine which devices will be affected by the removal of the driver.

Using objects to record information about drivers prevents the I/O manager from needing to know details about individual drivers. The I/O manager merely follows a pointer to locate a driver, which provides a layer of portability and allows new drivers to be loaded easily. Representing devices and drivers with different objects also makes it easy for the I/O system to assign drivers to control additional or different devices if the system configuration changes.

## 8.3.3 I/O Request Packet

The IRP is where the I/O system stores information it needs to process an I/O request. When a thread calls an I/O service, the I/O manager constructs an IRP to represent the operation as it progresses through the I/O system. The I/O manager stores a pointer to the caller's file object in the IRP. Figure 8-21 on the following page shows the relationship between an IRP and I/O system objects.

An IRP consists of two parts: a fixed portion (called a header) and one or more stack locations. The fixed portion contains information such as the type and size of the request, whether the request is synchronous or asynchronous, a pointer to a buffer for buffered I/O, and state information that changes as the request progresses. An IRP stack location contains a function code, function-specific parameters, and a pointer to the caller's file object. In Figure 8-21, the IRP stack location contains the WRITE function code.

While active, each IRP is stored in an IRP queue associated with the thread that requested the I/O. This allows the I/O system to find and delete any outstanding IRPs if a thread terminates or is terminated with outstanding I/O requests.

## 8.3.4 Adding Layered Drivers

Figure 8-21 illustrated how the I/O manager calls a single-layered device driver. The I/O manager uses the caller's file handle to locate device and driver objects and then calls the device driver. Most I/O operations are not this direct, however. Usually more than one driver must be called to process an I/O request.

![](images/page_301_image_1.webp)

③ The I/O manager uses the driver object to locate the WRITE dispatch routine and calls it, passing the IRP

| Dispatch Routine(s) | Start I/O | Interrupt Service Routine (ISR) | DPC Routine |
| --- | --- | --- | --- |

Figure 8-21. Calling a Driver

The design of the I/O system allows one driver to be layered on top of another; that is, one driver performs an action based on information stored in the first stack location of the IRP and then passes the request to another driver, storing the information the second driver requires in a second IRP stack location. For example, writing data to a file on a hard disk requires at least two driver layers, as shown in Figure 8-22.

![](images/page_302_image_1.webp)

Figure 8-22. Layering a File System Driver and a Disk Driver

This figure illustrates the division of labor between two layered drivers. The I/O manager receives a write request that is relative to the beginning of a particular file. The I/O manager passes the request to the file system driver, which translates the write operation from a file-relative operation to a starting location (a sector boundary on the disk) and a number of bytes to read. The file system driver calls the I/O manager to pass the request to the disk driver, which translates the request to a physical disk location and transfers the data.

Because all drivers—both device drivers and file system drivers—present the same framework to the operating system, another driver can be easily inserted into the hierarchy without altering the existing drivers or the I/O system. For instance, several disks can be made to seem like a very large single disk by adding a driver. Such a driver actually exists in Windows NT to provide fault tolerant disk support. This logical, multivolume driver is located between the file system and disk drivers, as shown in Figure 8-23.

Notice in this example that adding another driver in the hierarchy does not affect either the file system driver or the disk driver. They perform the same actions as they did previously. The I/O manager uses internal data structures that are created when a driver is loaded and subsequently mounted to determine which drivers to call and in which sequence order to access a device.

## 8.3.5 Issues in Driver Development

Two special features of Windows NT—multiprocessing and power failure recovery—require some extra consideration when creating a driver. A multiprocessing environment is one in which an interrupt can occur on one processor while the same type of interrupt is being serviced on another, causing the driver to execute on two processors at once. This environment forces a driver to use a different model for its operation than the models used in the MS-DOS and OS/2 operating systems, for example.

Windows NT also provides the capability to recover after a power failure occurs. With most operating systems, when the power fails while they are running, the systems generally crash, losing any I/O operations that are in progress. In contrast, if a Windows NT system is equipped with an uninterruptible power supply (UPS), it warns users about imminent power failures well in advance and then shuts the system down in a controlled fashion. If the computer is equipped with a battery backup for memory, Windows NT provides a “warm boot” capability that allows the I/O system to recover I/O operations that were in progress when the failure occurred.$^{8}$ This section describes some driver design considerations resulting from NT’s multiprocessing and power failure recovery capabilities.

## 8.3.5.1 Multiprocessing

A symmetrical multiprocessing environment is one in which the same system code can run simultaneously on more than one processor. Although the operating system as a whole must concern itself with functioning properly on

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">8. This feature might not be available in the first release of the system.</span></small>

![](images/page_304_image_1.webp)

Figure 8-23. Adding a Layered Driver

multiprocessor computers, nowhere are multiprocessing considerations more evident than in the I/O system, particularly in device drivers.

The central requirement for making code work in a multiprocessing environment is to protect shared resources from being used by two threads of execution at the same time. Like other system components, a driver can execute on two or more processors at once, and therefore it must synchronize its access to driver data by using a kernel-defined spin lock. In the I/O system, shared resources include not only device driver data structures but also single-user devices. For example, if two threads attempt to write to a printer at the same time, their output should not be interspersed.

Handling device interrupts correctly on a multiprocessor system is a unique area of concern in the I/O system. Much device driver code runs at the IRQL in effect when a caller initiates an I/O operation. For normal user-mode threads, this is the lowest IRQL available (low level, or normal operation). Device driver interrupts, on the other hand, occur at high IRQLs. Therefore, a device can generate an interrupt and cause its ISR to execute while its own device driver is already running. If the device driver was modifying data that its ISR also modifies, such as device registers, heap storage, or static data, the data can become corrupted when the ISR executes. Figure 8-24 illustrates.

This scenario is not limited to multiprocessor operating systems. A variation of the problem can also occur in single-processor operating systems. To prevent the problem, device drivers in OS/2 and MS-DOS, for example, typically disable interrupts (using the CLI instruction on Intel's x86 hardware) while accessing device registers or other data shared in an ISR. This blocks interrupts and allows the device driver to execute without the possibility that the ISR might break in and access the same data.

![](images/page_305_image_5.webp)

Figure 8-24. Data Corruption in a Device Driver

This strategy is effective on single-processor systems. On multiprocessor systems, however, disabling interrupts on one processor does not prevent an interrupt from occurring and being serviced on another processor. For example, suppose a thread running on Processor 1 disables interrupts and then begins writing data to the parallel port. While the thread is writing data to the port's buffer, the printer attached to the port interrupts for service. Processor 2, on which interrupts are not disabled, takes the interrupt and begins executing the ISR for the parallel port. This ISR writes data to the port buffer. The buffer is now in an unknown state.

To avoid this situation, a device driver written for NT must synchronize its access to any data that the device driver shares with its ISR. Before attempting to update shared data, the device driver must lock out all other threads to prevent them from updating the same data structure. Furthermore, the lock it uses must be stored in memory global to all processors. The NT kernel provides special synchronization routines that device drivers must call when they access data that their ISRs also access. These kernel synchronization routines keep the ISR from executing while the shared data is being accessed.

It should be apparent after this discussion that, although ISRs require special attention, any data that a device driver uses is subject to being accessed by the same device driver running on another processor. Therefore, it is critical for device driver code to synchronize its use of any global or shared data. If that data is used by the ISR, the device driver must use kernel synchronization routines; otherwise, the device driver can use a kernel spin lock.

## 8.3.5.2 Power Failure Recovery

When a power failure occurs, even if the power is restored so quickly that the outage is imperceptible to people, electronic components—and I/O devices, in particular—are likely to notice the disruption. Any data stored in a device register, for example, can be corrupted, and the device itself can be knocked offline or can be reset to a random state.

Because device drivers execute in kernel mode with access to system memory, a power failure that affects device operation can cause serious problems in an operating system. To prevent these problems in Windows NT, each device driver must know when the power has failed, however momentarily, and must reset the device it operates to a known state after the failure. Also, any I/O operation that was interrupted should be restarted, but if that is not possible, at least the I/O manager should be notified that an I/O operation failed so that an error condition can be returned to the caller.

The I/O manager, together with the NT kernel, provides a capability that allows device drivers to handle power failure interrupts gracefully. When the power fails, a power failure interrupt occurs, and the operating system has a brief period of time in which to prepare for the outage. The kernel quickly copies into memory all important system registers, including the program counter. If the computer's memory is equipped with a battery backup, this information is saved, and when the power returns, the kernel and the I/O system can use the saved information to restart execution where they left off. The I/O system can restart or terminate I/O operations that were interrupted.

In NT, each device driver can perform several tasks to help it recover from power failures. First, each device driver can create and register a power recovery routine that resets its device to a known state after a power outage. After the power is restored, the kernel locates and executes each driver's power recovery routine.

Second, each driver ensures that a power failure interrupt cannot occur while the driver is writing sequences of critical data to its device. This is important because, when power is restored, the processor will resume its execution at the program counter at which it was interrupted. Any device operation that was in progress might or might not have completed correctly and should be restarted from the beginning. Before writing any critical data to hardware registers, each device driver first ensures that the power hasn't already failed and then momentarily blocks power failure interrupts by raising its processor's IRQL to power level. After writing its data, each device driver immediately lowers the IRQL (actually, restores the previous IRQL). If a power failure occurs in the meantime, the interrupt is postponed briefly until the program counter has advanced past the critical operation. This ensures that when the system restarts, the device driver will not jump into the middle of a critical operation, assuming erroneously that a preceding, important step succeeded.

## 8.4 In Conclusion

The NT I/O system comprises a number of software modules, including the I/O manager and a series of components falling under the broad classification of “driver.” The I/O manager defines NT’s model of I/O processing and performs functions that are common to, or required by, more than one driver. Its chief responsibility is to create IRPs representing I/O requests and to shepherd the packets through various drivers, returning results to the caller when an I/O is complete.

Drivers include not only traditional device drivers, but also file system, network, named pipe, and other drivers. All drivers adopt a common structure and communicate with one another and the I/O manager by using the same mechanisms. The I/O manager accepts I/O requests and locates various drivers by using I/O system objects, including driver and device objects. Because drivers present a common structure to the operating system, they can be layered one on top of another to achieve modularity and reduce duplication between drivers. Internally, the NT I/O system operates asynchronously to achieve high performance and provides both synchronous and asynchronous I/O capabilities to user-mode subsystems.

Designing drivers for NT is different from designing drivers for other operating systems because the drivers must work correctly on multiprocessor systems and can participate in NT's power failure recovery procedures. However, all drivers are written in a high-level language to lessen development time and to enhance their portability. The following chapter examines networking in Windows NT, a topic that includes two special NT drivers: the redirector and the Windows NT server.