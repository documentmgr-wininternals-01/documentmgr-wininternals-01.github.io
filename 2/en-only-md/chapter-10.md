
# Windows NT 5.0 and Beyond

In this chapter, we'll take a look ahead at Microsoft Windows NT 5.0. Windows NT 5.0 is a massive release, with significant new operating system and network functionality being added to many areas of the system. It is not, however, a rewrite—many aspects of the kernel system architecture remain the same or are being extended. And like all releases of Windows NT, it will be upward compatible with existing applications and network installations.

The first part of this chapter is an overview of the new features in Windows NT 5.0. I won't describe the internal changes here (and I'll explain why in a bit) but rather the new external features. Although some of these features required extensions to the executive and the kernel (notably Plug and Play, power management, 64-bit large memory support, and the job object), most of them are additions to the existing code base and didn't involve major structural changes. In other words, the fundamental operating system architecture is not changing in Windows NT 5.0. This stability affirms that Windows NT has met one of its key design goals mentioned in Chapter 1—extensibility. The fact that the system has been able to evolve to the degree it has without rearchitecting fundamental mechanisms in the executive and the kernel is a testimony to the forward thinking of the original design team.

I'll also briefly describe the enhancements being made to Microsoft Cluster Server and Microsoft Windows NT Terminal Server. We'll then take a closer look at Plug and Play and power management, since the changes to these features are been more significant and involve the subsystems covered in this book. At the end of the chapter, you'll get a brief introduction to the plans for a true 64-bit version of Windows NT.

## Overview of the New Features in Windows NT 5.0

In this section, I'll briefly summarize the major new features in Windows NT 5.0. This overview is based on information available in early 1998. Many of you will already be running Windows NT 5.0 (either in its beta form or possibly in its final release) and hence are already working with these new features.

When Microsoft released the Windows NT 5.0 beta 1, it made available a number of technical white papers that explain the key enhancements in Windows NT 5.0. You can find these white papers at www.microsoft.com/ntserver (just follow the links to Windows NT 5.0 white papers) and www.microsoft.com/ntworkstation. The new programming interfaces in the Microsoft Win32 application programming interface (API) are already showing up in the Platform Software Development Kit (SDK) documentation on MSDN. (Even the Win32 API header files in the Platform SDK contain the entry points for new Windows NT 5.0 functions.) The changes to the device driver model are also explained in the beta version of the Windows NT Device Driver Kit (DDK).

Now let's begin our tour of Windows NT 5.0.

## Active Directory

The Active Directory is one of the most important new features in Windows NT 5.0. It will greatly simplify the tasks involved in administering and managing large Windows NT networks, and it will improve the user's interaction with networked resources.

The Active Directory stores information about all resources on the network and makes this information easy for developers, administrators, and users to find and use. It provides a single, consistent, open set of interfaces for performing common administrative tasks, such as adding new users, managing printers, and locating resources throughout the distributed computing environment. The Active Directory data model has many concepts similar to X.500. The directory holds objects that represent various resources, which are described by attributes. The universe of objects that can be stored in the directory is defined in the schema. For each object class, the schema defines what attributes an instance of the class must have, what additional attributes it can have, and what object class can be a parent of the current object class. This directory structure has the following key features:

■ Flexible hierarchical structure

■ Efficient multimaster replication

■ Granular security delegation

■ Extensible storage of new classes of objects and properties

■ Standards-based interoperability through Lightweight Directory Access Protocol (LDAP) version 3 support

■ Scalability to millions of objects per store

■ Integrated dynamic Domain Name System (DNS) server

■ Programmable class store

The Active Directory also makes it easier for users, administrators, and application code to find resources on the network. A user can search for resources from the In The Directory option on the Find utility or browse for resources from the Directory icon in Network Neighborhood. Application code can also search or browse for resources using a well-defined set of APIs from any programming language.

Programmability and extensibility are significant capabilities of the Active Directory. Developers and administrators deal with a single set of directory service interfaces, regardless of the installed directory service(s). The programming interface, called the Active Directory Service Interfaces (ADSI), is accessible by any language. Details on ADSI are on MSDN in the Platform SDK documentation. You can also access the directory using the LDAP API. The LDAP C API, defined in RFC 1823, is a lower-level interface available to C programmers.

The Active Directory is also the key underpinning that enables the improvements in distributed system security.

## Distributed Security Extensions

Windows NT distributed security has many new features to simplify domain administration, improve performance, and integrate Internet security technology based on public-key cryptography. Here are some highlights of the Windows NT 5.0 Distributed Security Services:

The Active Directory provides the store for all domain security policy and account information. The Active Directory, which provides replication and availability of account information to multiple Domain Controllers (formerly known as Backup Domain Controllers), is available for remote administration. Multiple master replicas of the Active Directory at other Domain Controllers are updated and synchronized automatically.

The Active Directory supports a multilevel hierarchical tree namespace for user, group, and machine account information. Accounts can be grouped by organizational units rather than with the flat-domain account namespace provided by earlier versions of Windows NT. Management of trust relationships among domains is simplified through treewide transitive trust throughout the domain tree.

■ Administrator rights to create and manage user or group accounts can be delegated to the level of organizational units. Access rights can be granted to individual properties on user objects to allow, for example, a specific individual or group to have the right to reset passwords but not to modify other account information.

■ Windows NT security includes new authentication based on Internet standard security protocols, including Kerberos version 5 and transport layer security (TLS) for distributed security protocols, in addition to supporting Windows NT LAN Manager authentication protocols for compatibility.

The implementation of secure channel security protocols supports strong client authentication by mapping user credentials in the form of public-key certificates to existing Windows NT accounts. Common administration tools are used to manage account information and access control, whether you are using shared secret authentication or public-key security.

Windows NT supports the optional use of smart cards for interactive logon in addition to passwords. Smart cards support cryptography and secure storage for private keys and certificates, enabling strong authentication from the desktop to the Windows NT domain.

Windows NT provides the Microsoft Certificate Server for organizations to issue X.509 version 3 certificates to their employees or business partners. Windows NT 5.0 introduces CryptoAPI certificate management APIs and modules to handle public-key certificates, including standard format certificates issued by either a commercial certificate authority, third-party certificate authority, or the Microsoft Certificate Server included in Windows NT. System administrators define which certificate authorities are trusted in their environment and, therefore, which certificates are accepted for client authentication and access to resources.

External users who don't have Windows NT accounts can be authenticated using public-key certificates and mapped to an existing Windows NT account. Access rights defined for the Windows NT account determine the resources the external users can use on the system. Client authentication using public-key certificates allows Windows NT to authenticate external users based on certificates issued by trusted certificate authorities.

■ Windows NT users have easy-to-use tools and common interface dialog boxes for managing the private-key/public-key pairs and the certificates they use to access Internet-based resources. Storage of personal security credentials, which uses secure disk-based storage, is easily transported with Microsoft's proposed industry-standard protocol, Personal Information Exchange. The operating system also has integrated support for smart-card devices.

## Encryption

The encrypting file system (EFS) in Windows NT 5.0 allows the storing of encrypted files on NTFS volumes. The EFS particularly addresses security concerns raised by tools that allow users to access files from an NTFS volume without an access check (such as NtRecover from www.winternals.com). With the EFS, data in NTFS files is encrypted on disk. The encryption technology used is based on public keys and runs as an integrated system service, making it easy to manage, difficult to attack, and transparent to the user. If a user attempting to access an encrypted NTFS file has the private key to that file, he or she will be able to open the file and work with it as a normal document. A user without the private key to the file is simply denied access.

The EFS is tightly integrated with NTFS. Its device driver component runs in kernel mode and uses the nonpaged pool to store file-encryption keys, ensuring that they never make it to the paging file. The following key components comprise the EFS:

■ Win32 APIs These APIs provide programming interfaces for encrypting plaintext files, decrypting or recovering ciphertext files, and importing and exporting encrypted files (without decrypting them first).

■ EFS driver The EFS driver is layered on top of the NTFS. It communicates with the EFS service to request file-encryption keys, DDFs, DRFs, and other key management services. It passes this information to the EFS file system run-time library (FSRTL) to perform various file system operations (open, read, write, and append) transparently.

■ FSRTL callouts The FSRTL is a module within the EFS driver that implements NTFS callouts to handle various file system operations (such as reads, writes, and opens) on encrypted files and directories as well as operations to encrypt, decrypt, and recover file data when it is written to or read from disk. Even though the EFS driver and the FSRTL are implemented as a single component, they never communicate directly. They use the NTFS file control callout mechanism to pass messages to each other, which ensures that NTFS participates in all file operations. The operations implemented using the file control mechanisms include writing the EFS attribute data (data decryption field [DDF] and date recovery field [DRF]) as file attributes and communicating the file-encryption key computed in the EFS service to FSRTL such that it can be set up in the open file context. This file context is then used for transparent encryption and decryption on writes and reads of file data from disk.

■ EFS service The EFS service is part of the security subsystem. It uses the existing LPC communication port between the local security authority server and the kernel-mode security reference monitor (described in Chapter 6) to communicate with the EFS driver. In user mode, the EFS service interfaces with CryptoAPI to provide file-encryption keys and generate DDFs and DRFs.

These components are illustrated in Figure 10-1.

![](images/page_481_image_4.webp)

Figure 10-1

Encryption architecture

File encryption can use any symmetric encryption algorithm. The first release of the EFS will expose DES (Data Encryption Standard) as the encryption algorithm. Future releases will allow alternate encryption schemes.

## Security Configuration Editor

Another key enhancement in the area of security is the new Security Configuration Editor. The primary goal of this editor is to provide a single point of administration for Windows NT-based system security. It will allow administrators to configure and analyze the system security policy, such as how and when users can log on to the system, password policy, overall system object security, audit settings, domain policy, and so forth. It can also be used to modify security settings on users, files, directories, services, and the registry.

To address the need for security analysis in Windows NT, the Security Configuration Editor will provide analysis at a micro level. It is designed to provide information about all system aspects related to security. Security administrators can view the information and perform security risk management for their entire information technology (IT) infrastructure.

The process of configuring security in a Windows NT-based network can be complex and detailed in terms of the system components involved and the level of change that might be required. The Security Configuration Editor allows the administrator to define a number of configuration settings and have them enacted in the background. With this tool, configuration tasks can be grouped and automated; they no longer require numerous, iterative key presses and repeat visits to a number of different applications to configure a group of machines.

What the Security Configuration Editor is not designed to do is replace system tools that address different aspects of system security—such as User Manager, Server Manager, Access Control List Editor, and so forth. Rather, its goal is to complement them by defining an engine that can interpret a standard configuration template and perform the required operations automatically in the background. Administrators can continue to use existing tools to change individual security settings whenever necessary.

## Distributed File Services

Microsoft Distributed File System (DFS) for Windows NT Server is a network server component that makes it easier for users to find and manage data on the network. DFS makes it easy to create a single directory tree that includes multiple file servers and file shares in a group, division, or enterprise. In addition, DFS gives the user a single directory that can span a vast number of file servers and file shares, making it easy to “browse” the network to find the data and files needed. Browsing the DFS directory is easy because DFS subdirectories can be assigned logical, descriptive names no matter what name the file server or file share has.

DFS was shipped as a layered extension to Windows NT 4.0, but it had a number of limitations that are corrected with Windows NT 5.0 (such as a single location for the distributed directory information, which, if not accessible, limits access to DFS shares).

## NTFS Extensions

Besides integration with encryption, NTFS in Windows NT 5.0 contains a number of extensions for server systems. These extensions require converting existing NTFS 4.0 partitions to a modified on-disk format called NTFS 5. Here are the main enhancements:

\- Disk quotas can be specified on a per-user basis, thus providing the ability to limit the use of disk storage.

■ Security descriptors (access control lists, or ACLs) can be stored once but referenced in multiple files, thus saving disk space.

■ Native support for properties (such as found on OLE compound files), including general indexing support for these properties, is available. Properties are stored natively as NTFS streams, allowing fast querying.

■ Reparse points, which allow the implementation of symbolic links, mount points for arbitrary file system volumes, and remote storage for Hierarchical Storage Management (HSM).

■ Support for sparse files means that you can create files or extend them to a large size without allocating the disk space at the time of the file extend. Instead, disk allocation is deferred until specified in a write operation.

\- Distributed link tracking through the use of unique IDs that can be assigned to files or directories is now possible. This capability will improve the current method of storing a reference to a file (for example, in OLE links or desktop shortcuts). Renaming the target file breaks the links to that file. Renaming a directory breaks all the links to files in that directory and all files and directories underneath it. NTFS 5.0 will support the creation and assignment of unique IDs to a file or directory and guarantee that it will retain that ID.

■ The ability to add disk space to an NTFS volume without rebooting has been added.

■ Decompressing and recompressing compressed file data when transmitted over a network can be avoided, reducing CPU overhead on the server.

## Microsoft Management Console

The Microsoft Management Console (MMC) provides system administrators with a common console for viewing network functions and using administrative tools. The MMC displays consoles that host programs called snap-ins, which provide the functionality needed to administer the network. The MMC meets the following goals:

\- Offers a single, integrated user interface for management tools Instead of the variety of interfaces in today's management tools, MMC provides a common, consistent user interface to management functions.

\- Provides a single host for all management tools The MMC doesn't replace existing enterprise console and management applications; it allows them to be packaged as snap-ins so that they can be accessed from a single interface.

■ Facilitates task delegation Using the MMC, a system administrator can group subsets of administrative tasks into tools and forward those tools to other users for task completion.

\- Lowers total cost of ownership for the desktop Being able to delegate tasks, group tools and processes logically, and manage through a single interface allows systems administrators to better organize their tools and tasks and simplify remote administration.

In addition to providing integration and commonality of administrative tools, the MMC also enables total console customization so that administrators can create management consoles that include only the administrative tools they need. Customization helps make administration more task-based because the tools relate more closely to the tasks that need to be performed.

Besides the MMC, Windows NT 5.0 adds Web-Based Enterprise Management (WBEM), which provides the Common Information Model (CIM)-based system instrumentation required to build management applications. The Windows Management Interface (WMI) layer enables device drivers and system components to surface instrumentation data and events to WBEM-based applications. Microsoft will use the MMC (not WBEM) for future management applications in Windows NT and the BackOffice family of applications. Also, the MMC is user extensible—the programming interfaces will be documented on MSDN.

## Microsoft Software Installer

Automatic application installation allows an administrator to specify a set of applications that will always be available to a user or a group of users. If a required application isn't available when needed, it is automatically installed. By using Windows NT 5.0 installation services, IT managers will be able to deploy or update applications to any user or group of users with a few simple steps from a central location. Applications will be automatically loaded onto the machine of a user in the group either in part or entirely, depending on the need, the next time the user logs on.

The new Windows NT Server 5.0 transaction-based software installer plays a key role in the Zero Administration Windows initiative by providing several key features, including these:

■ Integration with the Active Directory

■ Standard package format and installation service, which handles installing, repairing, removing, and dependency tracking of components

■ Resiliency, which means that products can be repaired, transactions can be rolled back, and redundant install points can be used to help maintain applications over time

■ Just-in-time (JIT) installations in which applications can be designed to install components on demand

\- Support for lockdown, which allows installation of advertised applications to be successfully completed even when logged-on users don't have enough rights to install these applications

The Microsoft Software Installer (MSI) allows “no touch” application and operating system maintenance. Windows NT Workstation 5.0 will virtually eliminate the need to “visit” desktops for any type of software-related issues. MSI is an enabling technology on which scalable software life-cycle management products can be built.

## Storage Management

Windows NT 5.0 includes improved disk management capabilities that allow administrators to perform online tasks without shutting down the system or interrupting users (for example, to create, extend, or mirror a volume). The new Windows NT 5.0 Backup utility allows administrators to back up data to disk as well as to tape. Unlike previous versions of the Windows NT Backup utility, which required users to back up data to tape drives only, this version allows users to back up data to a wide variety of media, such as tape drives, external hard disk drives, Zip disks, and logical drives.

Management tasks such as mounting and dismounting media or drive functions are now done by a utility called the Windows NT Media Services (NTMS). This utility presents a common interface to robotic changers and media libraries, enables multiple applications to share local libraries and tape or disk drives, and controls removable media within a single-server system.

Other improvements include an enhanced version of the NTFS file system, which offers many performance enhancements and support for file encryption and per-user disk quotas to monitor and limit disk space use.

## IntelliMirror

IntelliMirror is a set of management technologies that benefits users and IT managers by combining the power and flexibility of distributed computing with the reliability and security of a tightly managed environment. At its core, IntelliMirror works by “intelligently mirroring” a user’s data, applications, system files, and administrative settings on Windows NT 5.0-based servers. The MIS is an enabler of IntelliMirror. This new technology enables the following improvements in administration, setup, and recovery of user environments:

\- Replaceable PCs If a user's PC breaks, because the user's environment is mirrored on the server, PCs will be easily and quickly replaced. When the user logs on, his or her complete environment, including data, applications, preferences, and administrative policies is automatically restored.

■ Policy-based administration Administrators will find it easy to apply policies, such as custom desktops, automatic application installation, and controlled access to applications, to any user or group of users. To support roaming users, these profiles follow the user while he or she is logging onto any Windows NT Workstation 5.0-based PC on the corporate network.

IntelliMirror offers the following user-oriented benefits:

Automatic installation of operating system and applications If a user's PC stops working, the complete desktop environment—including data, applications, preferences, and administrative policies—will be restored quickly and easily the next time the user logs on to an existing or a new Windows NT Workstation 5.0-based PC.

\- True roaming user support Users will be able to access their complete desktop environment while “roaming” to any Windows NT Workstation 5.0-based PC on a corporate network.

■ Offline storage Users will be able to more easily take local and key network-based resources offline, such as on a laptop computer. Personal data will automatically synchronize when the user reconnects to the network.

## Application Development

Windows NT 5.0 is the platform that enables the next generation of distributed Internet and intranet applications. Built-in services such as Active Directory, Microsoft Internet Information Server, Microsoft Message Queue Server, and Microsoft Transaction Server provide developers with the infrastructure to rapidly develop richer, more reliable enterprise applications. Application services such as dynamic HTML, multimedia, transactions, and server-side scripting enable rich clients and robust servers.

Extensions to Distributed COM (DCOM) will support communication among objects on different computers—on a local area network (LAN), on a wide area network (WAN), or even on the Internet—so that applications can be distributed at locations that make the most sense. DCOM makes it easy to write a distributed application that scales from the smallest single computer environment to the largest pool of server machines while using network bandwidth carefully and providing great response times for users. DCOM also takes advantage of existing custom and off-the-shelf components and provides a smooth migration path to sophisticated load-balancing and fault-tolerance features.

## Job Object

Windows NT 5.0 contains an extension to the process model called a job. A job object is a namable, securable, sharable object that controls certain attributes of processes associated with the job. A job object's basic function is to allow groups of processes to be managed and manipulated as a unit. In some ways, the job object compensates for the lack of a structured process tree on Windows NT (yet in many ways is more powerful than a UNIX-style process tree). The job object also records basic accounting information for all processes associated with the job and for all processes that were associated with the job but have since terminated.

A job object can contain limits that are forced on each process associated with the job, limits such as these:

Default working set minimum and maximum Defines the specified working set minimum and maximum for each process in the job. (This is not a jobwide working set—each process has its own working set with the same minimum and maximum values.)

■ Jobwide user-mode CPU time limit Limits the maximum amount of user-mode CPU time that the processes in the job can consume (including processes that have run and exited). Once this limit is reached, all the processes in the job will be terminated with an error code and no new processes can be created in the job (unless the limit is reset). The job object is signaled, so any threads waiting on the job will be released.

Per-process user-mode CPU time limit Allows each process in the job to accumulate only a fixed maximum amount of user-mode CPU time and then terminates it (with no chance to clean up).

■ Maximum number of active processes Limits the number of concurrently executing processes in the job.

\- Job processor affinity Sets the processor affinity mask for each process in the job. (Individual threads can alter their affinity to any subset of the job affinity, but processes can't alter their process affinity setting.)

\- Job process priority class Sets the priority class for each process in the job. Threads can't increase their priority relative to the class (as they normally can). Attempts to increase thread priority are ignored. (No error is returned on calls to SetThreadPriority, but the increase doesn't occur.)

Jobs can also be set to queue an entry to an I/O completion port object, which other threads might be waiting on with the Win32 GetQueuedCompletion-Status function.

You can also place security limits on processes in a job. You can set a job such that each process runs under the same jobwide access token. You can then create a job to restrict processes from impersonating or creating processes that have access tokens that contain the local administrator's group. In addition, you can apply security filters such that when threads in processes contained in a job impersonate client threads, certain privileges and security IDs (SIDs) can be eliminated from the impersonation token.

Finally, you can also place user interface limits on processes in a job. Such limits include being able to restrict processes from opening handles to windows owned by threads outside the job, reading and/or writing to the clipboard, and changing the many user interface system parameters via the Win32 SystemParametersInfo function.

A process can be a member of only one job object, and once established, its association with the job can't be broken; all processes created by the process and its descendants are associated with the same job as well. Operations performed on the job object affect all processes associated with the job object.

As you can see in Table 10-1, several new Win32 functions are being added to create and manipulate jobs.

Table 10-1 New Win32 API Functions for Jobs

| Function | Description |
| --- | --- |
| CreateJobObject | Creates a job object (with an optional name) |
| OpenJobObject | Opens an existing job object by name |
| AssignProcessToJobObject | Adds a process to a job |
| TerminateJobObject | Terminates all processes in a job |
| SetInformationJobObject | Sets limits |
| QueryInformationJobObject | Retrieves information about the job, such as CPU time, page fault count, number of processes, list of process IDs, quotas or limits, and security limits |

Details on the job object will be included in a future edition of the Platform SDK.

## Plug and Play and WDM

Windows NT 5.0 will include enhancements to simplify device driver development and device management. These enhancements include power management, Plug and Play, and support for the new Microsoft Win32 Driver Model (WDM).

Plug and Play makes it easy to install and troubleshoot new hardware. Plug and Play support in Windows NT 5.0 includes a new Hardware Wizard, the Device Manager, and improved support for laptop computers. The new Hardware Wizard consolidates the most commonly used hardware-related tools and functions into a single wizard, making device management easier and faster. Adding new hardware, changing device properties, unplugging or ejecting devices, and resolving hardware conflicts are just a few of the operations that the Hardware Wizard can perform.

Plug and Play is part of the WDM, which is a new, unified driver model for Windows NT 5.0 and Microsoft Windows 98. WDM will enable new devices to have a single driver for both operating systems. (Windows NT 5.0 will continue to support existing Windows NT 4.0 drivers.) WDM drivers are binary-compatible across Windows NT 5.0 x86 and Windows 98 platforms and are source-portable to Windows NT 5.0 RISC-based platforms. The WDM interfaces are based on the Windows NT driver model but have significant extensions for Plug and Play and power management.

A WDM driver includes the DDK header file wdm.h. Exclusively Windows NT 5.0 kernel-mode drivers continue to include the same DDK header file as for previous releases, ntddk.h, or another system-supplied header specific to a type of device, such as scsi.h.

Windows NT 5.0 Plug and Play drivers aren't limited to using the WDM interfaces. Drivers can call other interfaces to support legacy Windows NT drivers, detection, or other Windows NT-specific capabilities that WDM doesn't provide. Keep in mind that if a driver uses features specific to Windows NT, it is no longer compatible with Windows 98. If a driver will be used under both Windows NT and Windows 98, only WDM interfaces can be used.

Plug and Play is described in more detail later in the chapter.

## Very Large Memory on Alpha

Windows NT 5.0 adds support for accessing up to 28 GB of memory on Digital Alpha AXP systems. This extension is called VLM, for Very Large Memory. VLM won't be supported on the x86 family of processors. As you'll see in the next section, Microsoft is building a true 64-bit version of Windows NT that will run on the Alpha AXP and the upcoming Intel IA64 architecture.

Windows NT 4.0 has always supported 64-bit offsets for file I/O operations but has limited each process to a private 2-GB (or on Windows NT Server, Enterprise Edition, a 3-GB) address space. VLM allows an application to use 64-bit pointers and therefore directly access an address space that is much larger than 2 GB. This extension is being implemented to meet the needs of data-intensive applications, such as database management systems, in which the application needs to keep a large amount of information in physical memory. Restricting that information to fit within the 2-GB (or even the 3-GB) address space isn't acceptable for such applications.

With VLM, applications on Alpha systems can address up to 28 GB of memory beyond their 2-GB private address space. Figure 10-2 shows the address space layout and where the VLM region exists.

![](images/page_491_image_3.webp)

## Figure 10-2

Address space layout on Alpha

To provide access to the large memory area, a 64-bit pointer data type is required. (See \_\_ptr64 added in Visual C++ 5.0 for Alpha.) A small set of new Win32 APIs is being added to operate on memory using 64-bit pointers. These functions provide the following basic services:

\- Allocate, free, protect, and query page-aligned blocks of memory addressable through 64-bit pointers (VirtuaAllocVlm, VirtualFreeVlm, VirtualProtectVlm, and VirtualQueryVlm).

Copy, move, zero, and fill memory using either 32-bit or 64-bit addresses (MoveMemoryVlm, CopyMemoryVlm, FillMemoryVlm, and ZeroMemoryVlm).

\- Map files into the large memory area (MapViewOfFileVlm, UnMapViewOfFileVlm).

\- Read data from a noncached file into memory using a 64-bit address. I/O can be done asynchronously only by using either an I/O completion port or an event object for notification (ReadFileVlm).

Write data from memory into a noncached file using a 64-bit pointer. I/O can be done asynchronously only by using either a completion-port-based completion or an event-object-based completion (Write-FileVlm).

\- Read and write the virtual memory of a specified process using 64-bit pointers to define the memory range in the other process to be addressed (ReadProcessMemoryVlm, WriteProcessMemoryVlm).

For interface details on these services, see MSDN.

VLM has an important restriction on the virtual addresses that can be addressed by 64-bit pointers, namely that such addresses must be backed by locked-down physical memory. In other words, all committed VLM memory must be backed by physical memory that must be available at the time the address space is committed. The virtual address space used to map this memory can be reserved, but the actual memory committed must be backed by physical memory. Page faults are never taken on VLM addresses unless these addresses are being used to map an actual data file; hence, paging files are never used for any of this memory. Page faults are taken only on mapped data files, and each page will be faulted only once (when first accessed) and then effectively locked into memory, never to be removed.

Despite these restrictions, VLM does meet the need for the class of applications described above that demand high-speed access to large portions of memory.

## User Improvements

Windows NT 5.0 will include the same Web-integrated graphical user interface (GUI) as Windows 98, called the Active Desktop. This GUI is based on the evolution of Dynamic HTML rendering technology. The Active Desktop allows you to browse your computer in the same way you surf Web sites. You can also use Web pages as backgrounds in individual folder windows supported by the shell. The following are some of the other user interface improvements included in Windows NT 5.0:

\- Customizable taskbar with a user-defined toolbar

■ Personal FAX services (This capability was added after the release of Windows NT 4.0.)

Content-indexing support in the file system, which allows searches based on the value of attributes of compound documents

■ DirectX 5.0 support, which affords high-performance execution of graphics-intensive applications, such as games

■ DVD support

■ Multiple monitor support

Three other user improvements—Task Scheduler, Windows Scripting Host, and international extensions—warrant special attention.

## Task Scheduler

Windows NT has a rudimentary scheduling facility called the Schedule service. Its basic user interface is the At command, not an especially user-friendly tool because it requires a fair amount of familiarity with the arcane world of the command prompt. (The Windows NT Resource Kit includes a GUI interface to the Schedule service.)

The new Task Scheduler in Windows NT 5.0 provides a user-friendly GUI that is the same on both Windows 98 and Windows NT, with the exception of added security features in Windows NT. The interface is fully integrated into the operating system and is accessible from the My Computer icon on the desktop. You can drag and drop programs right into Task Scheduler to quickly add a new task, or you can use the Create Scheduled Task wizard.

You can schedule any script, program, or document to be invoked at any time or any interval, every day to once a year, and on events such as system boot, user logon, or system idle. A task is saved as a file with a .JOB extension, which enhances the ability to move from computer to computer. Administrators can create scheduled maintenance task files and place them where needed. You can access the Task Folder remotely from the Network Neighborhood as well as send tasks in e-mail.

On Windows NT, scheduled tasks are created and executed based on standard Windows NT security permissions. Because Windows NT is a multiuser environment, when tasks are created, a username and password are required that will set the current security context in which the task will execute. This requirement allows multiple tasks to run on a single computer in the security context that was supplied. Multiple users can each have their own individual scheduled tasks.

The Task Scheduler also provides a fully programmable set of interfaces. The Task Scheduler is a COM-based object, which adds all the advantages of COM, including language independence and platform independence (as well as remote capabilities provided by DCOM). All of the functionality in the Task Scheduler is completely accessible from these APIs.

## Windows Scripting Host

Windows NT 5.0 supports direct script execution from the GUI or the command line. This support is provided through the Windows Scripting Host (WSH) and allows administrators or users to save time by automating many user interface actions, such as creating a shortcut, connecting to a network server, disconnecting from a network server, and so on.

Previously, the only native scripting language supported by the Windows operating system was based on the MS-DOS command language. Although this MS-DOS-based scripting language is fast and small, it has limited features compared to modern scripting languages. WSH supports a language-independent architecture called ActiveX scripting, which supports newer, more robust scripting languages such as Microsoft Visual Basic script and JavaScript but also allows other software companies to build Microsoft ActiveX scripting engines for languages such as Perl, TCL, REXX, and Python.

## International Extensions

Since its initial design stages, Windows NT has incorporated international support through Unicode and resource files that store user interface elements in multiple languages. Windows NT 5.0 is the culmination of several years of progressive improvements in the operating system's international support.

In previous editions of Windows NT, Asian and Middle East editions were a superset of the core U.S. and European editions and contained additional APIs to handle more complex text input and layout requirements. In Windows NT 5.0, all APIs are contained in all language editions.

Windows NT 5.0 will support the input and display of languages used in many locales. Because all language editions of Windows NT 5.0 are based on the same core code—the same API set, the same character encoding, the same fonts and character tables—it will be much easier to maintain multilingual networks and machines using Windows NT 5.0 and to create applications that can easily support multilingual documents.

In addition, every language edition will ship with the components necessary to support the input, display, and formatting of text in all languages that Windows NT supports. For example, each CD will include at least one font to represent each script supported by the system.

## System Extensions

Windows NT Server supports two integrated extensions to the operating system: Microsoft Cluster Server (bundled with Windows NT Server, Enterprise Edition) and Windows NT Terminal Server for Windows NT Server 4.0. Windows NT 5.0 is being enhanced to support the evolution of these products.

## Clusters

The first release of clustering support for Windows NT shipped with Windows NT Server, Enterprise Edition 4.0. This initial version supported a two-server cluster. This feature improves data and application availability by allowing two servers to trade ownership of the same hard disks within a cluster. When a system in the cluster fails, the cluster software automatically recovers the resources and transfers the work from the failed system to the other server within the cluster. As a result, the failure of one system in the cluster doesn't affect the other systems, and in many cases, the client applications are completely unaware of the failure—meaning high server availability for users. In addition, this two-server cluster system can be used for manual load-balancing and for unloading servers for planned maintenance, without downtime.

With Windows NT 5.0, the same technology will roll forward with enhancements for setup and ease of management as the primary focus. Future releases will incorporate support for more than two nodes.

## Microsoft Terminal Server

Microsoft Windows NT Terminal Server is an extension to Windows NT Server 4.0 that provides multiuser access support to the Windows operating system family product line. This allows access to 16-bit or 32-bit Windows-based applications from any of the following types of desktops:

A new class of low-cost hardware, commonly referred to as Windows-based Terminals, that will be marketed by third-party hardware vendors

■ Any existing 32-bit Windows desktop operating system, such as Microsoft Windows 95, Windows 98, or Windows NT Workstation (running the 32-bit Windows NT Terminal Server client as a window within the local desktop environment)

■ Older 16-bit Windows-based desktops running the Windows 3.11 operating system (running the 16-bit Windows NT Terminal Server client as a window within the local desktop environment)

■ X-based Terminals, Apple Macintosh, MS-DOS, Network Computers, and UNIX-based desktops (via a third-party add-on product)

## Components of Windows NT Terminal Server

Windows NT Terminal Server consists of three components—the Windows NT Server multiuser core, the “super-thin” Windows-based client software, and the Remote Desktop Protocol.

Windows NT Server multiuser core The multiuser server core provides the ability to host multiple, simultaneous client sessions on Windows NT Server. Windows NT Terminal Server is capable of directly hosting compatible multi-user client desktops running on a variety of Windows-based and non-Windows-based hardware. Standard Windows-based applications don't need to be modified to run on the Windows NT Terminal Server, and all standard Windows NT-based management infrastructure and technologies can be used to manage the client desktops.

Super-thin client The client software presents, or displays, the familiar 32-bit Windows user interface on a range of desktop hardware, from Windows-based Terminal devices to PCs running Windows 95, Windows 98, Windows NT Workstation, or Windows for Workgroups.

Remote Desktop Protocol This protocol allows a super-thin client to communicate with the Windows NT Terminal Server over the network. This protocol is based on the International Telecommunications Union (ITU) T.120 protocol, which is currently used in Microsoft NetMeeting. It is tuned for high-bandwidth enterprise environments and will also support encrypted sessions.

## Operating System Support in Windows NT 5.0

Windows NT Terminal Server for Windows NT 4.0 replaced a number of key system components, such as the Win32 subsystem and NTOSKRNL.EXE. In Windows NT 5.0, all the changes necessary to support Windows NT Terminal Server are being integrated into the base product. (Details on packaging, pricing, and licensing of Windows NT Terminal Server in the Windows NT 5.0 time frame are yet to be decided.)

The main extension is the virtualization of sessions. A session consists of the processes and other system objects (such as the window station, desktops, and windows) that represent a single user's workstation logon session. Each process will now map to a session-specific copy of the kernel-mode portion of the Win32 subsystem (WIN32K.SYS). In addition, each session will have its own copy of the Win32 subsystem process (CSRSS.EXE) and logon process (WINLOGON.EXE). The session manager process (SMSS.EXE) is responsible for creating new session objects, which means loading a session-private copy of WIN32K.SYS and creating the session-specific instances of CSRSS and WINLOGON.

To accomplish the virtualization of sessions, all sessionwide data structures allocated by the Win32 subsystem are being moved from systemwide paged pool to a new session pool, mapped at system virtual address 0xA4000000. When the process is first created, the address range 0xA0000000 through 0xAFFFFFFF will be mapped to the session-specific copy of WIN32K.SYS and its associated memory pool that corresponds to the session that process belongs to. A session working set is also being added so that processes within a session will compete for physical memory among themselves, not against other sessions.

The system will still see a single pool of threads when it comes to scheduling decisions—the scheduling code isn't being changed to be aware of sessions. And no changes are being made to the context-switch code to recognize when switching from one thread in one session to another thread in another session, because the process page directory for the process that owns the thread will already have been initialized properly to point to the session-specific memory areas in system space.

Session objects are created only if Terminal Server is enabled—in other words, a typical Windows NT Workstation or Windows NT Server system won't have the additional session data structures added to support Terminal Server.

## Plug and Play and Power Management

Plug and Play is a combination of hardware and software support that enables a computer system to recognize and adapt to hardware configuration changes with little or no user intervention. With Plug and Play, a user can add or remove devices dynamically, without manual configuration and without any intricate knowledge of computer hardware. For example, a user can dock a portable computer and use the docking station's Ethernet card to connect to the network without changing the configuration. Later, the user can undock that same computer and use a modem to connect to the network—again without making any manual configuration changes.

Plug and Play allows a user to change a computer's configuration with the assurance that all devices will work together and that the machine will boot correctly after the changes are made. Before I describe the changes being made to Windows NT to support Plug and Play and power management, let's review how the Plug and Play architecture has evolved.

## The Evolution of Plug and Play

Support for Plug and Play was first provided in Windows 95; since that time, however, Plug and Play has evolved dramatically. This evolution is largely a result of the OnNow design initiative, which defines a comprehensive, systemwide approach to controlling system and device configuration and power management. One product of the OnNow initiative is the Advanced Configuration and Power Interface (ACPI) version 1.0 specification, which defines a new system board and BIOS interface that extends Plug and Play data to include power management and other new configuration capabilities, all under complete control of the operating system.

Unlike Plug and Play support in Windows 95, the Windows NT 5.0 Plug and Play implementation doesn't rely on an Advanced Power Management (APM) BIOS or a Plug and Play BIOS. These two BIOS implementations designed for Windows 95 were early attempts to support Plug and Play and power management. ACPI provides these services for both Windows NT 5.0 and Windows 98.

The ACPI methods defined are independent of the operating system or the CPU. ACPI specifies a register-level interface to core Plug and Play and power management functions and defines a descriptive interface for additional hardware features. This arrangement gives system designers the ability to implement a range of Plug and Play and power management features with different hardware designs while using the same operating system driver. ACPI also provides a generic system-event mechanism for Plug and Play and power management.

## Windows NT 5.0 Implementation

The Windows NT 5.0 Plug and Play architecture is designed to meet the following two goals:

■ Extend the existing Windows NT input/output infrastructure to support Plug and Play and power management while also supporting industry hardware standards for Plug and Play

■ Achieve common device driver interfaces that support Plug and Play and power management for many device classes under Windows NT 5.0 and Windows 98

In Windows NT 5.0, Plug and Play support is optimized for laptop, workstation, and server computers that include ACPI system boards. In addition, Plug and Play device driver support for many device classes is provided by

WDM, which also supports power management and other new capabilities that the operating system can configure and control.

Windows NT 5.0 provides the following support for Plug and Play:

■ Automatic and dynamic recognition of installed hardware This support includes initial system installation, recognition of Plug and Play hardware changes that occur between system boots, and response to run-time hardware events such as dock/undock and device insertion/removal.

Hardware resource allocation (and reallocation) Drivers for Plug and Play devices do not assign their own resources. Instead, the required resources for a device are identified when the operating system enumerates the device. The Plug and Play Manager retrieves the requirements for each device during resource allocation. Based on the resource requests each device makes, the Plug and Play Manager assigns the appropriate hardware resources such as I/O ports, IRQs, DMA channels, and memory locations. The Plug and Play Manager reconfigures resource assignments when needed, such as when a device is added to the system and requests resources that are already in use.

\- Loading of appropriate drivers The Plug and Play Manager determines which drivers are required to support a particular device and loads those drivers.

An interface for driver interaction with the Plug and Play system The interface consists primarily of I/O routines, Plug and Play I/O request packets (IRPs), required driver entry points, and information in the registry.

■ Interaction with power management One of the key features of both Plug and Play and power management is dynamic handling of events. The addition or removal of a device is an example of such a dynamic event, as is the ability to awaken a device or put it to sleep. Plug and Play and power management both use WDM-based functions and have similar methods for responding to dynamic events.

Registration for device notification events Plug and Play enables user-mode code to register for and be notified of certain Plug and Play events. The RegisterDeviceNotification routine allows callers to filter exactly the class or device for which they want to receive notification. The method of notification can be specific, such as a file system handle, or general, such as a class of devices. Legacy Windows NT notification methods will continue to work as before.

## Driver Changes

The native Windows NT 5.0 Plug and Play support results in the following changes for developers who previously created drivers under the Windows NT 4.0 device driver model:

Bus drivers separate from the HAL Bus drivers control an I/O bus, including per-slot functionality that is device-independent. In the new architecture, bus drivers have moved out of the hardware abstraction layer (HAL) to coordinate with changes and extensions made to existing kernel-mode components, such as the executive, device drivers, and the HAL. (Microsoft generally provides Bus drivers.)

■ New methods and capabilities to support device installation and configuration The new design includes changes and extensions to existing user-mode components, such as the Spooler, class installers, Control Panel applications, and Setup. In addition, new kernel-mode and user-mode Plug and Play-enabled components have been added.

■ New Plug and Play APIs to read and write information from the registry For the new design, changes and extensions were made to the registry structure. This structure supports Plug and Play and allows the registry to be enhanced in future versions of Windows NT, while also providing backward compatibility.

Windows NT 5.0 will support legacy Windows NT drivers, but since these don't support Plug and Play and power management, systems running these drivers will have reduced capabilities in these two areas. Manufacturers who want to support complete Plug and Play capabilities for their devices and who want the same drivers to function on both Windows NT and Windows 98 will need to develop new drivers that integrate the latest Plug and Play and power management functionality.

The Windows NT 5.0 DDK documents the driver modifications required to allow current drivers to work in a Windows NT 5.0 Plug and Play system.

## Windows NT 5.0 Plug and Play Architecture

The components involved in Plug and Play are shown in Figure 10-3 and described in the following subsections.

![](images/page_501_image_3.webp)

## Figure 10-3

Windows NT 5.0 Plug and Play architecture

## I/O Manager

The I/O manager, described in Chapter 7, provides core services for device drivers. It translates user-mode read and write commands into read or write IRPs. It manages all the other main operating system IRPs. These interfaces work as they did in Windows NT 4.0.

## Kernel-Mode Plug and Play Manager

The kernel-mode Plug and Play Manager directs bus drivers to perform enumeration and configuration and device drivers to add devices, start devices, and so on. It also coordinates with the user-mode Plug and Play counterpart to pause or remove devices that are available for such actions.

The Plug and Play Manager maintains a device tree, viewable through Device Manager, which keeps track of the active devices in the system and information about those devices. The Plug and Play Manager updates the device tree as devices are added and removed or as resources are reallocated. The device tree is hierarchical, with devices on a bus represented as children of the bus adapter or controller. The registry is the central repository for static hardware information. Plug and Play system components and drivers build, maintain, and access new and existing subtrees in the registry.

## Power Manager and Policy Manager

The Power Manager is the kernel-mode component that works in combination with the Policy Manager to handle power management APIs, coordinate power events, and generate power management IRPs. For example, when several devices need to be turned off, the Power Manager collects those requests, determines which requests must be serialized, and then generates appropriate power management IRPs.

The Policy Manager monitors activity in the system and integrates user status, application status, and device driver status into power policy. In specified circumstances or on request, the Policy Manager generates IRPs to change device power states.

## WDM Interface for Plug and Play

The I/O system provides a layered architecture for drivers that includes WDM drivers, driver layers, and device objects.

Types of drivers From the Plug and Play perspective, there are three kinds of drivers:

A bus driver services a bus controller, adapter, bridge, or any device that has child devices. Bus drivers are required drivers, and Microsoft generally provides them; each type of bus on a system has one bus driver.

A function driver is the main device driver and provides the operational interface for its device. It is a required driver unless the device is used raw (an implementation in which I/O is done by the bus driver and any bus filter drivers). The function driver for a device is typically implemented as a driver/minidriver pair. In such driver pairs, a class driver (usually written by Microsoft) provides the functionality required by all devices of that type, and a minidriver (usually written by the device vendor) provides device-specific functionality. The Plug and Play Manager loads one function driver for each device.

A filter driver sorts I/O requests for a bus, a device, or a class of devices. Filter drivers are optional and can exist in any number, placed above or below a function driver and above a bus driver. Usually, filter drivers are supplied by system original equipment manufacturers (OEMs) or independent hardware vendors (IHVs).

In most cases, lower-level filter drivers modify the behavior of device hardware. For example, a lower-level class-filter driver for mouse devices could provide acceleration, performing a nonlinear conversion of mouse movement data.

Upper-level filter drivers usually provide added-value features for a device. For example, an upper-level device filter driver for a keyboard can enforce additional security checks.

Driver layers Each device has two or more driver layers: a bus driver for the underlying I/O bus (or the Plug and Play Manager for root-enumerated devices) and a function driver for the device. Optionally, one or more filter drivers can be provided for the bus or device.

Device objects A driver creates a device object for each device it controls; the device object represents the device to the driver. The three kinds of device objects that pertain to Plug and Play are physical device objects, functional device objects, and filter device objects. Physical device objects represent a device on a bus; every Plug and Play API that refers to a device refers to the physical device object. Functional device objects represent the functionality of a device to a function driver. Filter device objects represent a filter driver as a hook to add value. These three kinds of device objects are all of the type DEVICE\_OBJECT, but they are used differently and can have different device extensions.

## WDM Bus Drivers

Bus power management and Plug and Play are controlled by WDM bus drivers, which are standard WDM drivers that expose bus capabilities. In the Plug and Play context, any device from which other devices are enumerated is referred to as a bus. A bus driver responds to new Plug and Play and power management IRPs and can be extended using filter drivers.

The bus driver is primarily responsible for the following tasks:

■ Enumerating the devices on its bus

■ Reporting dynamic events on its bus to the operating system

■ Responding to Plug and Play and power management IRPs

■ Multiplexing access to the bus (for some buses)

■ Generically administering the devices on its bus

During enumeration, a bus driver identifies the devices on its bus and creates device objects for them. The method a bus driver uses to identify connected devices depends on the particular bus.

A bus driver performs certain operations on behalf of the devices on its bus but usually doesn't handle reads and writes to the devices on its bus. (A device's function driver handles these.) A bus driver acts as a function driver for its controller, adapter, bridge, or other device.

Microsoft provides bus drivers for most common buses, including Peripheral Component Interconnect (PCI), Plug and Play Industry Standard Architecture (ISA), Small Computer System Interface (SCSI), and universal serial bus (USB). IHVs or OEMs can provide other bus drivers. A bus driver can be implemented as a driver/minidriver pair, the way a SCSI port/miniport pair drives a SCSI host adapter. In such driver pairs, one driver is linked to the second driver, and the second driver is a DLL.

The ACPI driver fulfills the role of both bus driver and function driver. ACPI allows the system to learn about devices that either don't have a standard way to enumerate themselves (that is, legacy devices) or are newly defined ACPI devices to be enumerated by ACPI. ACPI also installs upper-level filter drivers for devices that have functionality beyond the standard for their bus. For example, if a PCI bus driver installs a graphics controller with power controls that aren't supported by the PCI bus, the device can access its added functionality if the ACPI driver loads an upper-level filter driver for it.

## WDM Device Drivers

WDM device drivers are usually the function driver/minidriver pair and filter drivers mentioned earlier. In addition to providing the operational interface for its device, function drivers play an important role in a power-managed system, contributing information (as the policy owner for the device) about power management capabilities and carrying out actions related to transitions between sleeping and fully-on power states.

## User-Mode Plug and Play Components

The Windows NT 5.0 user-mode APIs for controlling and configuring devices in a Plug and Play environment are 32-bit extended versions of Windows 95-based Configuration Manager APIs. In Windows 95, the Configuration Manager is a virtual device driver (VxD) that exposes these routines as services to both ring 0 and ring 3 components. In Windows NT 5.0, these routines expose functionality from the user-mode Plug and Play Manager and are exclusively user-mode APIs. These APIs can be used by applications for customized hardware event management and to create new hardware events.

## Plug and Play Certification

Although Plug and Play brings exciting new functionality to the Windows NT I/O system, its success will rely on the timely availability of certified Plug and Play device drivers when the operating system ships. Therefore, device driver writers need to incorporate Plug and Play and power management functionality into their drivers as soon as possible so that they can be submitted to the Microsoft Windows Hardware Quality Lab for testing and certification. (See www.microsoft.com/hwdev for more information.)

## 64-Bit Windows NT

In 1997, Microsoft announced plans to implement a fully 64-bit version of Windows NT. The target processor architectures are the existing 64-bit Alpha AXP platform and the upcoming Intel 64-bit (IA64) processors (the first implementation code-named Merced). A fully 64-bit Windows NT means that each 64-bit process will have a large, flat address space (initially at least 512 GB in size). The reason for supporting this platform is the same reason Microsoft moved from a 16-bit to a 32-bit address space—ever increasing requirements for storing and processing huge amounts of data in memory.

NOTE Although the VLM extensions in Windows NT 5.0 alleviate to some degree the address space limitations in 32-bit Windows NT, they present a variation of the process address space that requires special application support. Also, processes are limited to the storing of data in the large memory area. Finally, only the VLM-enabled Win32 API functions support 64-bit pointers—many other system functions don't. In 64-bit Windows NT, all APIs that accept pointers will accept 64-bit pointers.

In 64-bit Windows NT, the Win32 API will be extended to a true 64-bit programming interface called Win64. Various parameters that currently reference 32-bit memory addresses will be widened to 64-bit pointers. This new API will be designed to make porting from Win32 as straightforward as possible and will allow a vendor to maintain a single source that can be compiled to produce both a Win32 and Win64 binary. The 64-bit Windows NT will run existing 32-bit applications on both Alpha and Merced and new 64-bit applications in native 64-bit mode. However, mixing of the two within the same process won't be permitted.

This was just a brief preview of the strategy to provide 64-bit Windows NT. Developers should stay tuned for further information from Microsoft on plans for 64-bit Windows NT and how you can port your 32-bit source code to a Win32/Win64 common code base to prepare for 64-bit Windows NT.

## Conclusion

In this chapter, you've gotten a glimpse of the changes in Windows NT 5.0. Again, for more complete information about the new or enhanced features in Windows NT 5.0, see the white papers and technical specifications available on Microsoft's Web site as well as on MSDN and TechNet.