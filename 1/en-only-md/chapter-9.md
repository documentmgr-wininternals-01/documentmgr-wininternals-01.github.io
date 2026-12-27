# CHAPTER NINE

# NETWORKING

During Windows NT's development, one could walk through the hallways occupied by the development team and see perhaps half the people wearing one or another of the many t-shirts given to Microsoft employees at one meeting or another, or for achieving one milestone or another. In the networking group's hallway, the most frequently observed t-shirt carried this image:$^{1}$

![](images/page_310_image_3.webp)

We're building it in.

Until recently, personal computer networks were generally added to existing operating systems when the need for intercomputer communication arose. For example, Microsoft LAN Manager is sometimes referred to as a “network operating system,” but it’s actually a set of sophisticated applications and drivers that add networking capabilities to existing operating systems—in particular, MS-DOS, OS/2, and UNIX. It supplies facilities such as user accounts, resource security, and intercomputer communication mechanisms, including named pipes and mailslots. Although earlier versions of LAN Manager still perform those crucial functions for other operating systems, on Windows NT, networking software is no longer implemented as an add-on layer to the operating system. Instead, it is an integral part of the NT executive, with the capabilities listed above included in the operating system.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. Reproduced from a logo designed by Joe Belfiore and David Tuniman.</span></small>

So what does built-in networking mean? This question has several answers, but the most basic is that peer-to-peer (also called workgroup) networking software is included in the Windows NT product. The system is equipped to support file copying, electronic mail, and remote printing without requiring the user to install special server software on any of the machines. Because networking is an integral part of the operating system, the network software can exploit the internal operating system interfaces used by other components of the NT executive to optimize its performance. This topic is covered in detail later in this chapter.

In addition to building networking capabilities into the operating system, the overriding goal of the NT networking architecture, as described by Dave Thompson, development manager for the NT network team, was to give network software and network hardware manufacturers the ability to “plug ’n’ play” with NT. By this he means that existing networks, network drivers, and network servers (such as Novell NetWare, Banyan VINES, and Sun NFS) are able to interact and exchange data with Windows NT systems easily. With so many network protocols, cards, and drivers to support, Microsoft must rely on other vendors to help produce various parts of Windows NT’s network software. This task is made easier because Windows NT contains mechanisms that enable its built-in network software to be loaded into and out of the operating system; the same mechanisms can be used to load other network software into and out of the operating system.

In addition to allowing the loading (and unloading) of network software, Windows NT networking goals include the following:

\- Interoperate with existing versions of LAN Manager running on other operating systems.

\- Allow applications to access non-Microsoft file systems on networks other than LAN Manager without modifying their code.

\- Provide the proper facilities to construct distributed and “you bet your business” applications, such as Microsoft SQL Server, transaction processing applications, and so forth.

This chapter introduces some of the features that make Windows NT networking unique. The first section describes the major networking components and their connections to early Microsoft networking products. The second section elaborates on the meaning of “built-in networking.” The third section examines Windows NT’s open network design, which allows LAN Manager, NetWare, and other network components to be loaded into the operating system dynamically. The fourth section describes some of the ways in which Windows NT is equipped to support distributed applications through its named pipes, mailslots, and remote procedure call (RPC) facilities. The final section describes Windows NT’s advanced networking and distributed security facilities, which support the needs of large, corporation-wide computer networks.

## 9.1 Background

Networking is a complicated topic, steeped in historical footnotes and awash in acronyms—even though the entire history of computer networking is only about two decades old. In its infancy, networking simply meant connecting two computers with a wire and allowing files to be transferred from one computer to the other across the wire. Over time, computer manufacturers developed unique network architectures that worked within their own systems but didn’t work across different types of systems. Nowadays, however, it is common for individuals or businesses to own a mishmash of computer hardware, all of which must communicate.

In some ways, the challenge of intermingling different network architectures resembles the problem posed by the sundry I/O devices that operating systems must support. Incompatibilities abound, and one must establish a model into which the different components fit. In Windows NT, networking software is largely implemented as a series of sophisticated extensions to the NT I/O system. This makes sense if you view networking as the means by which users and applications can access not only local resources but also remote resources such as files and devices and, ultimately, processors.

Before examining the Windows NT networking software, the following two sections look first at the precursors to some of the Windows NT networking components and then at how those components fit into the standard model of networking.

## 9.1.1 History²

Microsoft's history in the networking business dates back to MS-DOS version 3.1. This version of MS-DOS added to the FAT file system necessary file-locking and record-locking extensions, which allowed more than one user to access MS-DOS files. With the release of MS-DOS version 3.1 in 1984, Microsoft also released a product called Microsoft Networks, which was informally referred to as “MS-NET.”

MS-NET established some traditions that carried over into LAN Manager and now into Windows NT. For example, when a user or an application issued an I/O request destined for a remote file, directory, or printer, MS-DOS detected the network reference and passed it to a component of the MS-NET software called the redirector. The MS-NET redirector accepted the request and sent it, or “redirected” it, to a remote server. Although completely redesigned and much more sophisticated, Windows NT networking also includes a redirector. In fact, it can incorporate multiple redirectors, each of which directs I/O requests to remote file systems or devices.

Another piece of MS-NET that has carried over into Windows NT is its server message block (SMB) protocol. Simply stated, a protocol is the set of rules and conventions by which two entities—and in this case, computers—communicate. Networking software generally consists of multiple levels of protocols layered one on top of another. Depending on which computers a system talks to, it might support (as Windows NT does) several different protocols at different levels in the hierarchy. MS-NET's SMB protocol is a high-level specification for formatting messages to be sent across the network. An API called the NetBIOS interface was used to pass I/O requests structured in the SMB format to a remote computer. Both the SMB protocol and the NetBIOS API subsequently were adopted in numerous industry networking products and appear in Windows NT as well.

A final carryover from MS-NET is the network server. MS-NET's network server was software that resided on the remote computer, transforming it into a dedicated file and print server. The software simply monitored the network connection and waited for SMBs to arrive. It then unpackaged them, determined what they were requesting, performed the operation (such as reading data from a file), and then sent the results back in another SMB message. The term server is often used in the context of networking to mean a computer that is set up to accept requests from a remote computer. However, you can think of a network server as functionally equivalent to a local server (a protected subsystem, in Windows NT terminology) that accepts requests from a process on another machine rather than from a process on the same machine.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. Steve Kanzler provided source material for portions of this section and the following section.</span></small>

Windows NT's built-in networking software includes a basic peer-to-peer network server that speaks the SMB protocol (making it compatible with MS-NET and LAN Manager). In addition, Windows NT can load other network servers and run them alongside its built-in server. For high-end or large networked enterprises, an additional product, tentatively called LAN Manager for Windows NT, will be available. It will transform a peer-to-peer networked workstation into an advanced domain server. A domain server has the ability to share user accounts and security information with multiple associated systems grouped together in a network domain and with other trusted network domains. It also supplies facilities to enable fault tolerant disks and other advanced features. These capabilities allow Windows NT to support the needs of large, corporation-wide networks.

Incidentally, MS-NET also included a set of utilities and a command syntax for accessing remote disks and printers. As you might have guessed, it included the NET USE X:\SERVER\SHARE nomenclature. Names prefixed with the string \ still indicate resource names on the network and are called uniform naming convention (UNC) names.

## 9.1.2 OSI Reference Model

In his classic book titled Computer Networks, Andrew Tanenbaum defines a computer network as “an interconnected collection of autonomous computers.” $^{3}$  That is, each computer is physically separate and runs its own operating system. This is the environment for which the Windows NT network architecture was designed.

The goal of network software is to take a request (usually an I/O request) from an application on one machine, pass it to another machine, execute the request on the remote machine, and return the results to the first machine. To accomplish this requires transforming the request several times along the way. A high-level request such as “read x number of bytes from file y on machine z” requires software to determine how to get to machine z and what communication software that machine understands. Then the request must be altered for transmission across a network—for example, divided into short packets of information. When the request reaches the other side, it must be checked for completeness, decoded, and sent to the correct operating system component to execute the request. Finally, the reply must be coded for sending back across the network.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">3. Andrew S. Tanenbaum, Computer Networks, 2d ed. (Englewood Cliffs, N.J.: Prentice-Hall, 1989), 2.</span></small>

To help different computer manufacturers standardize and integrate their networking software, the International Standards Organization defined a software model for sending messages between machines. The result is the Open Systems Interconnection (OSI) reference model. The model defines seven layers of software, as shown in Figure 9-1.

![](images/page_315_image_3.webp)

Figure 9-1. OSI Reference Model

The OSI reference model is an idealized scheme that few systems implement precisely, but it is often used to frame discussions of networking principles. Each layer on one machine assumes that it is “talking to” the same layer on the other machine. Both machines “speak” the same language, or protocol, at the same level. In reality, however, a network transmission must pass down each layer on the client machine, be transmitted across the network, and then pass up the layers on the destination machine until it reaches a layer that can understand and implement the request.

The purpose of each layer in the model is to provide services to higher layers and to abstract how the services are implemented at lower layers. Detailing the purpose of each layer is beyond the scope of this book, but here are some brief descriptions:

\- Application layer. Handles information transfer between two network applications, including functions such as security checks, identification of the participating machines, and initiation of the data exchange.

Presentation layer. Handles data formatting, including issues such as whether lines end in carriage return/line feed (CR/LF) or just carriage return (CR), whether data is to be compressed or encoded, and so forth.

\- Session layer. Manages the connection between cooperating applications, including high-level synchronization and monitoring of which application is “talking” and which is “listening.”

\- Transport layer. Divides messages into packets and assigns them sequence numbers to ensure that they are all received in the proper order. It also shields the session layer from the effects of changes in hardware.

Network layer. Handles routing, congestion control, and internetworking. It is the highest layer that understands the network's topology, that is, the physical configuration of the machines in the network, the type of cabling used to tie them together, and any limitations in bandwidth, length of cables that can be used, and so forth.

\- Data-link layer. Transmits low-level data frames, waits for acknowledgment that they were received, and retransmits frames that were lost over unreliable lines.

\- Physical layer. Passes bits to the network cable or other physical transmission medium.

The dashed lines in Figure 9-1 represent protocols used in transmitting a request to a remote machine. As stated earlier, each layer of the hierarchy assumes that it is speaking to the same layer on another machine and uses a common protocol. The collection of actual protocols through which a request passes on its way down and back up the layers of the network is called a protocol stack.

Figure 9-2 on the next page previews the components of Windows NT networking, how they fit into the OSI reference model, and which protocols they use between layers. The various components are described later in this chapter.

As the figure shows, the OSI layers do not correspond to actual software. Transport software, for example, frequently crosses several boundaries. In fact, people often refer to the bottom four layers of software collectively as the “transport.” Software components residing in the upper three layers are referred to as “users of the transport.”

The remainder of this chapter examines the networking components shown in Figure 9-2 (as well as others not shown in the figure), how they fit together, and how they relate to Windows NT as a whole.

![](images/page_317_image_3.webp)

Figure 9-2. OSI Model and Windows NT Networking Components

## 9.2 Built-In Networking

The previous section showed how some of Windows NT's networking components correspond to the OSI reference model. Figure 9-3 shows how they fit into Windows NT.

![](images/page_318_image_1.webp)

Figure 9-3. Simplified Client-Side View of Network I/O

User-mode software (the Win32 I/O API, for example) issues a remote I/O request by calling native NT I/O services. After some initial processing (described later), the I/O manager creates an I/O request packet (IRP) and passes the request to one of its registered file system drivers, in this case the Windows NT redirector. The redirector forwards the IRP to lower-layer drivers (the transport drivers), which process it and place it on the network.

When the request arrives at a Windows NT destination, it is received by the transport drivers and then passes through several more drivers. Figure 9-4 on the next page illustrates the receipt of a network write request. A read operation would follow the same path to the server, with the data returned through the reverse path. Details about the redirector, server, and transport drivers are presented later in this chapter.

![](images/page_319_image_1.webp)

Figure 9-4. Simplified Server-Side View of Network I/O

## 9.2.1 Network APIs

Consider how an application might access the network. Windows NT supplies several means:

\- Win32 I/O API. The I/O routines perform standard open, close, read, write, and other functions. They pass across the network only when the file or named pipe to be accessed exists on a remote machine. Generally this means that the filename is a UNC name or that the name starts with a drive letter that refers to a remote machine.

\- Win32 network (WNet) API. These routines are useful for applications, such as the Windows File Manager, that connect to and browse remote file systems. The WNet routines can be used to browse Microsoft or other file systems over a LAN Manager, NetWare, VINES, or other network.

\- Win32 named pipe and mailslot APIs. Named pipes provide a high-level interface for passing data between two processes, regardless of whether the recipient process is local or remote. Mailslots are similar, except that instead of providing a one-to-one communication path between the sender and receiver, mailslots provide one-to-many and many-to-one communication mechanisms. Mailslots are useful for broadcasting messages to any number of processes.

NetBIOS API. This API provides backward compatibility for those MS-DOS, 16-bit Windows, and OS/2 applications that pass streams of data directly across the network. A new 32-bit version is also supplied.

\- Windows Sockets API. This new API provides 16-bit and 32-bit sockets, a standard UNIX-style interface for networking. Windows NT also provides lower layers of code that support UNIX applications and allow Windows NT to easily participate in the wide-area Internet network.

■ Remote procedure call (RPC) facility. This runtime library and the compiler allow programmers to easily write distributed applications. (See Section 9.4.1 for more information.)

Each API finds its way to the network through a different route. Figure 9-5 on the next page shows Win32 I/O routines that the Win32 subsystem implements by calling NT I/O system services.$^{4}$ The I/O manager then issues IRPs to the redirector. The Windows Sockets API and the NetBIOS API, in contrast, are DLLs that call NT I/O services, and the I/O manager issues IRPs to the Windows Sockets and NetBIOS drivers, respectively.

As Figure 9-5 shows, calls to the WNet API (implemented as a DLL) detour through a networking component called the workstation service. In networking lingo, the term service refers to a server process that provides a specific function (meaning a job) and perhaps exports an API to support that function. The service functions include the following:

■ Administering the built-in redirector (the workstation service) and the server (the server service)

\- Sending alert messages to logged-on users (the alerter service)—for example, when the hard disk becomes full

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">4. Note that most Win32 API functions are optimized in a client-side Dt.I. and do not actually pass through the Win32 subsystem. See Chapter 5, "Windows and the Protected Subsystems," for more information.</span></small>

Receiving messages from other systems (the messenger service), such as notification when a print job is completed

![](images/page_321_image_2.webp)

Figure 9-5. Different Routes to the Network

A service is a process similar to a Windows NT protected subsystem. Some services simply run in the background, whereas others provide APIs that other processes' threads can call by sending messages to the service. Unlike the protected subsystems, services that supply APIs generally use the RPC message-passing facility rather than the LPC facility to communicate with clients. Using RPC makes the services available to processes on remote machines as well as to local processes. (See Section 9.4.1 for more information.)

The workstation service is essentially a user-mode “wrapper” for the Windows NT redirector. It performs work to support the WNet API, provides configuration functions for the redirector, and contains user-mode code for returning redirector statistics. When an application calls a WNet API function, the call passes first to the workstation service before going to the NT I/O manager and on to the redirector.

A component called the service controller is responsible for loading and starting Windows NT services. It is also the means by which those drivers that are not loaded at boot time are loaded into and unloaded from the system. Many of the networking components are implemented as drivers and are therefore loaded into the system (or removed from it) by the service controller.

## 9.2.2 Built-In Networking Components

Although many software components are involved in Windows NT networking, two of the most important are those with the longest history at Microsoft: the redirector and the network server. As in the original MS-NET software, the redirector steers locally issued I/O requests to a remote server, and the server receives and processes such requests.

Of course, except for the names, little else about the redirector or server resembles the early software. The originals were written in assembly language and entwined around existing MS-DOS system software. Although the new redirector and server are built into Windows NT, they have no dependencies on the hardware architecture that the operating system is running on. They are written in C and implemented as loadable file system drivers, which can be loaded or unloaded from the system at any time. They can also coexist with other vendors' redirectors and servers.

Implementing the redirector and server as file system drivers makes them a part of the NT executive. As such, they have access to the specialized interfaces that the I/O manager provides for drivers. These interfaces, in turn, were designed with the needs of the network components in mind. This access to driver interfaces, plus the ability to call cache manager functions directly, contributes greatly to the performance of the redirector and server.

The I/O manager's layered driver model mimics the natural layering of network protocols. Because the redirector and server are drivers, they can be layered on top of as many transport protocol drivers as necessary. This structure makes the network components modular and creates efficient transitions from the redirector or server layer down to the transport and physical layers of the network.

## 9.2.2.1 Redirector

A network redirector provides the facilities necessary for one Windows NT-based machine to access resources on other machines on a network. The Windows NT redirector can access remote files, named pipes, and printers. Because it implements the SMB protocol, it works with existing MS-NET and LAN Manager servers, allowing access to MS-DOS, Windows, and OS/2 systems from Windows NT. Security mechanisms ensure that the Windows NT data shared on the network connection is protected from unauthorized access.

As a file system driver, the redirector operates like other drivers. When it is loaded into the system, its initialization routine creates a device object (called \Device\Redirector) to represent it. The initialization routine also establishes function codes that represent the operations it handles and records the driver entry points (dispatch routines) for those operations. When the I/O manager receives a network I/O request, it creates an IRP and calls a dispatch routine in the redirector, passing along the IRP. After the redirector processes the request (by accessing the network), the IRP is completed, and results are returned to the caller.

Between sending a request and receiving a reply, the redirector has one primary task: to provide a “file system” that behaves like a local file system although it operates over an inherently unreliable medium (a network). The physical link from one computer to another simply fails much more often than that between a computer and its hard disk or floppy disk drive. When the link does fail, the redirector is responsible for recovering the connection, where possible, or for failing gracefully so that applications can retry the operation. The redirector uses various techniques to accomplish this. For example, it quietly reconnects to a server when a connection is lost. It also remembers which files were open and reopens them under certain circumstances. (Beneath the redirector, the transport layer ensures reliability for bit-level data transmissions.)

Like other file system drivers, the redirector must work within the asynchronous I/O model, supporting asynchronous I/O operations when they are issued. When a user-mode request is issued asynchronously (as described in Chapter 8, "The I/O System"), the network redirector must return immediately whether or not the remote I/O operation is finished. In most cases, an asynchronous network I/O request doesn't finish immediately, so the redirector must wait for its completion after returning control to the caller. Paradoxically, driver code is always activated by a calling thread, within that thread's context. It has no address space of its own or any threads. How can the driver call a routine to wait?

This problem is not unique to redirectors; most file system drivers have the same dilemma. In the original I/O system design, file system drivers that needed to perform processing in their own context simply created a kernel-mode process associated with the driver and used its threads to perform asynchronous processing. However, this solution was a costly one in terms of system memory usage. Therefore, a new solution was devised.

Windows NT has a special system process for initializing the operating system when it is booted. This process has several worker threads that loop, waiting to execute requests on behalf of drivers and other executive components that perform asynchronous work. If a file system driver needs a thread to perform asynchronous work, it queues a work item to this special process before returning control and a status code to the original caller. A thread in the system process is awakened and performs the operations necessary to process the I/O request and complete the original caller's IRP.

The redirector sends and receives SMBs to perform its work. Although for simplicity Figure 9-2 depicted the redirector and server as session-layer components in the OSI model of networking, the SMB protocol is really an application-layer protocol, as illustrated in Figure 9-6 on the next page.

The interface over which the redirector sends its SMBs is called the transport driver interface (TDI). The redirector calls TDI routines to transmit SMBs to the various transport drivers loaded into Windows NT. In order to call TDI functions, the redirector must open a channel called a virtual circuit to the destination machine and then send its SMBs over that virtual circuit. The redirector maintains one virtual circuit for each server to which Windows NT is connected and multiplexes requests destined for that server across the same virtual circuit. The transport layer below the redirector determines how to actually implement the virtual circuit and send the data across the network connection.

![](images/page_325_image_1.webp)

Figure 9-6. Using the SMB Protocol

Larry Osterman, the developer who transformed the MS-NET redirector into the MS-DOS LAN Manager 1.0 redirector and subsequently rewrote it for LAN Manager 2.0, also designed the Windows NT redirector. In addition to improving reliability, he was required to provide 100 percent compatibility with the existing SMB protocol. To accomplish this, he used the same protocol to pass messages to “down-level” (existing MS-NET and LAN Manager) servers. Maintaining this core protocol allows Windows NT to interact with Windows, OS/2, or MS-DOS servers running LAN Manager. For transmissions between Windows NT systems, Larry enhanced the core SMB protocol to support operations common in the NT I/O system. For example, the enhanced protocol can accommodate NT-specific operations such as opening a file for delete access, opening a directory, placing access control lists (ACLs) on files for security purposes, and performing query operations to retrieve information about files. In addition, the new SMB protocol passes text strings as Unicode characters to ensure correct transmission of characters from international character sets.

## 9.2.2.2 Server

Like the redirector, the Windows NT server is written for 100 percent compatibility with existing MS-NET and LAN Manager SMB protocols. This complete compatibility allows the server to process requests that originate not only from other Windows NT systems but also from other systems running LAN Manager software. Like the redirector, the server is implemented as a file system driver.

One might wonder why something named a “server” is not implemented as a server process. It could reasonably be expected that a network server would function like a protected subsystem—a process whose threads wait for requests to arrive from the network, execute them, and then return the results over the network. This approach was the most obvious choice, and Chuck Lenzmeier considered it carefully when he began designing the Windows NT server. Chuck, the primary developer of the server, with seven years of VAX/VMS-based networking and RPC experience behind him, decided instead to implement the server as a file system driver. Although the server isn’t a driver in the usual sense and although it doesn’t manage a file system, using the driver model provides advantages over implementing the server as a process.

The main advantage is that as a driver the server exists within the NT executive and can call the NT cache manager directly to optimize its data transfers. For example, if the server receives a request to read a large amount of data, it calls the cache manager to locate the data in the cache (or to load the data into the cache if it isn't already there) and to lock the data in memory. The server then transfers the data directly from the cache to the network, thus avoiding unnecessary disk accesses or data copying. Similarly, if asked to write data, the server calls the cache manager to reserve space for the incoming data and to be assigned a cache location for it. The server then writes the data directly into the cache. By writing to the cache rather than to disk, the server can return control to the client more quickly; the cache manager then writes the data to disk in the background (using the VM manager's paging software).

When calling the cache manager, the server is, in effect, assuming some of the responsibilities of the I/O manager to achieve more streamlined processing. Another way in which the server assumes this role is in formatting its own IRPs and passing them directly to the NTFS, FAT, and HPFS drivers. It can also choose to copy data into and out of the cache directly instead of creating IRPs. If it were a user-mode (or even a kernel-mode) subsystem, it would instead call NT I/O services to process incoming requests, which would require a little more overhead.

As a file system driver, the server also has a bit more flexibility than it would as a process. For example, it can register an I/O completion routine, which allows it to be called immediately after lower-layer drivers finish their processing, so that it can perform any postprocessing needed. Although the Windows NT server is implemented as a file system driver, other servers can be implemented either as drivers or as server processes.

Like the redirector, the server uses the initial system process to handle asynchronous I/O operations and those occasionally used, high-overhead operations that don't require optimal speed, such as opening a file. Operations that require utmost speed, such as reading and writing, are executed directly in the driver whenever possible in order to avoid the overhead of a context switch. Although it requires a context switch, using the initial system process to perform network operations allows the server to wait on object handles when necessary or to take page faults, neither of which it can do when executing in another thread's context at a raised IRQL. The ability to take page faults means that less of the server code must remain memory-resident.

When Windows NT is booted, the I/O manager loads those drivers that are required early in the boot sequence (such as the file system and disk drivers, the video driver, and the mouse and keyboard drivers). After the boot sequence progresses far enough to switch from kernel mode to user mode, the service controller is invoked to load the remaining drivers, including the redirector, the server, and the network transport drivers. The service controller loads these drivers by calling I/O system services, which copy them into memory and execute their initialization routines. Each driver's initialization routine creates a device object and inserts it into the object manager namespace. The service controller can also be invoked at any time after the system is running to load or unload network servers or to stop or start network services.

## 9.2.3 Name Resolution

One of the main objectives Windows NT accomplishes is to extend the reach of the local I/O system to include remote resources. Because all such resources are objects, the networking software must work within the local object structure in order to access those resources. When an application opens a file, it actually opens a handle to an NT file object. The file object contains data specific to that “opened instance” of the file—for example, data such as the share mode and the file pointer. Processing is the same when the file to be opened is located on a remote computer. The object manager gets involved by creating a file object and opening a handle to it.

As with local files, the remote filename that the application opens must be resolved; that is, the operating system must determine which device the file is on, which file system is used on the device, and where the file is located within the file system. For remote files, the operating system must also ascertain what machine the file is stored on and how to send a request to that machine.

Suppose the user has assigned a drive letter to a remote server by issuing the command NET USE T:\TOOLSERV\TOOLS. The workstation service creates a symbolic link object called T: in the NT object manager namespace, as shown in Figure 9-7.

![](images/page_328_image_2.webp)

Figure 9-7. Object Manager Namespace

Later a Win32 application opens the remote file T:\editor.exe. The Win32 subsystem translates the name into an NT object, \DosDevices\T:\editor.exe, and calls the NT executive to open the file. During processing, the object manager discovers that \DosDevices\T: is a symbolic link object and substitutes the specified name for \DosDevices\T:. As shown in Figure 9-8, \Device\Redirector is the name of the device object representing the Windows NT redirector, and T: refers to a remote LAN Manager share that the redirector will locate.

![](images/page_328_image_5.webp)

Figure 9-8. Resolving a Network Filename

Device objects are used in NT as a launching point into an object namespace that is not controlled by the NT object manager. When parsing an object name, if the object manager finds a device object in the path, it calls the parse method associated with the device object. In this case, the method is an I/O manager routine that calls the redirector. The redirector builds SMBs and passes them via a transport driver to a remote SMB server, which opens the file \editor.exe on \TOOLSERV\TOOLS. The NT object manager creates a local file object to represent the opened file and returns an object handle to the caller. Thereafter, any operation on the object handle passes directly to the Windows NT redirector.

A similar object namespace exists on the Windows NT destination system. The remote object namespace contains the name \Device\Server, which refers to the file system driver that implements Windows NT's built-in server functions. This device object is not used when the server receives a request, however; it is used only when a system administrator refers to the server by name while managing it.

## 9.3 Open Architecture

Because the network server is built into Windows NT, it might seem that the server is “hard-wired” and there to stay—but it isn’t. Dave Thompson’s “plug ‘n’ play” objective dictated that Windows NT be able to link to a variety of networks. Therefore, not only can the redirector, server, and transport drivers be loaded and unloaded dynamically, but a variety of such components can coexist. Windows NT supports networks other than LAN Manager in several ways:

It provides access to non-Microsoft file systems for resource connection and network browsing and for remote file and device I/O through a common Win32 API (the WNet API).

It allows multiple network transport protocol drivers to be loaded at the same time and allows redirectors to call a single, common interface to access them.

It supplies an interface and environment (NDIS 3.0) for network card drivers to access Windows NT transport drivers and to gain portability to future MS-DOS systems.

The following sections examine each of these capabilities and the software used to implement them.

## 9.3.1 User-Mode Access to Remote File Systems

As stated in Section 9.2.1, the Win32 WNet and I/O APIs provide two ways for user-mode applications to access files (and other resources) on remote systems. Both of these APIs use the capabilities of the redirector to find their way to the network. Although the earlier discussion focused on the built-in network software, additional redirectors can be loaded into the system to access different types of networks. This section expands on the original example by examining the software that decides which redirector to invoke when remote I/O requests are issued. The responsible components are these:

\- Multiple provider router (MPR). A DLL that determines which network to access when an application uses the Win32 WNet API for browsing remote file systems

\- Multiple UNC provider (MUP). A driver that determines which network to access when an application uses the Win32 I/O API to open remote files

## 9.3.1.1 Multiple Provider Router for the WNet API

The Win32 WNet functions allow applications (including the Windows File Manager) to connect to network resources, such as file servers and printers, and to browse the contents of any type of remote file system. Because the API can be called to work across different networks using different transport protocols, software must be present to send the request correctly over the network and to understand the results that the remote server returns. Figure 9-9 on the next page shows the software responsible for this task.

A provider is software that establishes Windows NT as a client of a remote network server. Some of the operations performed by a WNet provider include making and breaking network connections, printing remotely, and transferring data. The built-in WNet provider includes a DLL, the workstation service, and the built-in redirector. Other network vendors need only supply a DLL and a redirector.

When an application calls a WNet routine, the call passes directly to the multiple provider router (MPR) DLL, a networking component designed by Chuck Chan. The MPR takes the call and determines which WNet provider recognizes the resource being accessed. Each provider DLL beneath the MPR supplies a set of standard functions collectively called the provider interface. This interface allows the MPR to determine which network the application is trying to access and to direct the request to the appropriate WNet provider software.

![](images/page_331_image_1.webp)

Figure 9-9. Multiple Provider Software

When called by the WNetAddConnection() API routine to connect to a remote network resource, the MPR checks the configuration registry to determine which network providers are loaded. It polls them one at a time in the order in which they are listed in the registry until a redirector recognizes the resource or until all available providers have been polled. (The order can also be changed by editing the registry database.)

The WNetAddConnection() routine can also assign a drive letter or device name to a remote resource. When called to do so, WNetAddConnection() routes the call to the appropriate network provider. The provider, in turn, creates an NT symbolic-link object that maps the drive letter being defined to the redirector (that is, the remote file system driver) for that network. Figure 9-10 illustrates how network resource names fit into the NT object manager namespace.

![](images/page_332_image_3.webp)

Figure 9-10. Resolving a Network Resource Name

Like the built-in redirector, other redirectors create a device object in the object manager namespace when they are loaded into the system and initialized. Then, when the WNet or other API calls the object manager to open a resource on a different network, the object manager uses the device object as a jumping-off point into the remote file system. It calls an I/O manager parse method associated with the device object to locate the redirector file system driver that can handle the request. (See Chapter 8, “The I/O System,” for more information.)

## 9.3.1.2 Multiple UNC Provider for Win32 File I/O

The multiple UNC provider (MUP), designed by Manny Weiser, is a networking component similar to the MPR. It fields I/O requests destined for a file or a device that has a UNC name (names beginning with the characters \, indicating that the resource exists on the network). The MUP takes such requests and, like the MPR, determines which local redirector recognizes the remote resource.

Unlike the MPR, the MUP is an NT driver (loaded at system boot time) that issues I/O requests to lower-layer drivers, in this case to redirectors, as shown in Figure 9-11.

The MUP driver is activated when an application first attempts to open a remote file or device, specifying a UNC name (instead of a redirected drive letter, as described earlier in this chapter). When the Win32 subsystem receives such a request, the subsystem appends the UNC name to the string \DosDevices\UNC and then calls the NT I/O manager to open the file. This object name is the name of a symbolic link that resolves to \Device\Mup, a device object that represents the MUP driver, as shown in Figure 9-12.

![](images/page_333_image_4.webp)

Figure 9-11. Multiple UNC Provider (MUP)

![](images/page_334_image_1.webp)

Figure 9-12. Resolving a UNC Name

The MUP driver receives the request and sends an IRP asynchronously to each registered redirector. Then, it waits for one of them to recognize the resource name and reply. When a redirector recognizes the name, it indicates how much of the name is unique to it. For example, if the name is \HELENC\PUBLIC\inside\scoop.doc, the Windows NT redirector recognizes it and claims the string \HELENC\PUBLIC as its own. The MUP driver caches this information and thereafter sends requests beginning with that string directly to the Windows NT redirector, skipping the “polling” operation. The MUP driver’s cache has a timeout feature, so that after a period of disuse, the string’s association with a particular redirector expires.

If more than one redirector claims a particular resource, the MUP driver uses the configuration registry's list of loaded redirectors to determine which redirector takes precedence. The list of redirectors can be reordered by editing the registry database.

## 9.3.2 Transport Protocols

After a network-bound request reaches a redirector, the request must be delivered to the network. During the last decade, many different protocols for transmitting information across networks have evolved. Windows NT doesn't provide all the protocols, but it must at least allow them to be provided. And the easier it is to do, the better.

In Windows NT, transport protocols are implemented as drivers, which, like redirectors and servers, can be loaded into and out of the system. In a traditional networking model, a redirector that uses a particular transport protocol must know which type of input that protocol driver expects and send requests to it in that format. The lower layers of the redirector must be rewritten to support different data-passing mechanisms for each transport used.

Windows NT avoids this problem by providing a single programming interface—called the transport driver interface (TDI)—for redirectors and other high-level network drivers. TDI allows redirectors and servers to remain independent from transports. Thus, a single version of a redirector or a server can use any available transport mechanism, as shown in Figure 9-13.

TDI is an asynchronous, transport-independent interface that implements a generic addressing mechanism and a variety of services and libraries. Each transport driver provides the interface in its uppermost layer so that re-directors (and servers on remote Windows NT machines) can call it without regard to what transport is in use beneath the interface. To send a request, the I O manager calls a redirector, passing it an IRP to process. The built-in redirector handles such a request by passing SMBs across a virtual circuit connection to a remote server. Other redirectors can use different means to communicate with remote servers.

![](images/page_335_image_4.webp)

Figure 9-13. Transport Driver Interface (TDI)

TDI provides a set of functions that redirectors can use to send any type of data across a transport. The TDI supports both connection-based (virtual circuit) transmissions and connectionless (datagram) transmissions. Although LAN Manager uses connection-based communication, Novell's IPX software is an example of a network that uses connectionless communications. Microsoft initially supplies the following transports:

NetBEUI (NetBIOS Extended User Interface) transport. NetBEUI is a local-area transport protocol developed by IBM to operate underneath Microsoft's NetBIOS network interface.

\- TCP/IP (Transmission Control Protocol/Internet Protocol) transport. TCP/IP is a protocol developed for the U.S. Department of Defense to connect heterogeneous systems on a wide-area network. TCP/IP is commonly used in UNIX-based networks and allows Windows NT to participate in popular UNIX-based bulletin board, news, and electronic mail services. The TCP/IP transport operates in a STREAMS-compatible environment.

Other transports that exist or that are in development by Microsoft or other vendors include:

\- IPX/SPX (Internet Packet Exchange/Sequenced Packet Exchange). IPX/SPX is a set of transport protocols used by Novell Corporation's NetWare software.

DECnet transport. DECnet is a proprietary protocol used by Digital Equipment Corporation that is supplied to link Windows NT systems to DECnet-based networks.

\- AppleTalk. A protocol developed by Apple Computer, Inc., that allows Apple Macintosh systems to communicate with Windows NT.

XNS (Xerox Network Systems) transport. XNS is a transport protocol developed by Xerox Corporation that was used in early Ethernet networks.

The STREAMS environment is worthy of further mention. It is a driver-development environment in UNIX System V that allows transport drivers to achieve a high degree of portability from one operating system to another. The STREAMS environment (which maps to TDI at its upper boundary and to NDIS 3.0 at its lower boundary) allows the many STREAMS-based transport drivers that already exist to be plugged into Windows NT with little or no modification. Transport drivers such as IPX/SPX, DECnet, and others can be implemented either as STREAMS-based drivers or as monolithic drivers (such as NetBEUI).

## 9.3.3 NDIS Environment for Network Drivers

The protocol drivers described in the previous section don't place actual bits onto the network. The cable connection is provided by a network card or chip that either is built in or slides into an add-on slot in the back of a machine. Each network card (sometimes called a network adapter) is capable of communicating over a particular type of cable, using a particular network topology.$^{5}$

· Network cards come with network drivers, which in the past often implemented a specific network protocol—XNS or TCP/IP, for example. Because Windows NT allows many different protocol drivers to be loaded, each network card vendor using this approach might want to rewrite its drivers to support several protocols—not an ideal strategy. To help vendors avoid this unnecessary work, Windows NT provides an interface and an environment, called the network driver interface specification (NDIS), which shields network drivers from the details of various transport protocols, and vice versa. Figure 9-14 illustrates.

Instead of writing a transport-specific driver for Windows NT, network vendors provide the NDIS interface as the uppermost layer of a single network driver. Doing so allows any protocol driver to direct its network requests to the network card by calling this interface. Thus, a user can communicate over a TCP/IP network and a NetBEUI (or DECnet, NetWare, VINES, and so forth) network using one network card and a single network driver.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">5. This discussion assumes an old-fashioned network connected by a series of cables or perhaps telephone lines. However, modern network hardware also includes high-tech media such as fiber-optic cables, satellite links, and microwave transmitters.</span></small>

![](images/page_338_image_1.webp)

Figure 9-14. NDIS 3.0 Interface

The NDIS interface has been available in LAN Manager but is updated in Windows NT to NDIS version 3.0.$^{6}$ Version 3.0 is portable (written in C), is updated to use 32-bit addresses instead of 16-bit addresses, and is multiprocessor enabled. Like earlier versions, it can handle multiple independent network connections and multiple, simultaneously loaded transport protocols.

Each NDIS network driver is responsible for sending and receiving packets over its network connection and for managing the physical card on behalf of the operating system. At its lowest boundary, the NDIS driver communicates directly with the card or cards it services, using NDIS routines to access them. The NDIS driver starts I/O on the cards and receives interrupts from them. It calls upward to protocol drivers to indicate that it has received data and to notify them of its completion of an outbound data transfer.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">6. 3Com Corporation and Microsoft jointly developed NDIS versions 1.0 and 2.0.</span></small>

NDIS allows network drivers to be portable without containing embedded knowledge of the processor or operating system upon which they are running. The network drivers can call NDIS routines to shield themselves from platform-specific information so that they can move easily from one Windows NT system to another or from Windows NT to future MS-DOS/Windows systems. In Windows NT, the NDIS software calls NT kernel routines to acquire and release spin locks (for multiprocessor-safe operation) and calls I/O manager routines to connect interrupt objects to the appropriate IRQL in the kernel's dispatch table. These are only two examples of tasks that the network card driver would need to do for itself if it were written as an NT-specific driver. By calling NDIS routines instead, NDIS drivers written for Windows NT move easily to the Windows virtual device driver environment.

## 9.4 Distributed Application Environment

In contrast to his definition of a computer network, Andrew Tanenbaum defines a distributed system as one in which “the existence of multiple autonomous computers is transparent (i.e., not visible) to the user.” $^{7}$  That is, a single operating system controls several networked computers and schedules their processors. Windows NT is not a distributed operating system. It runs on multiprocessor computers, scheduling all processors, but it requires the processors to share memory.

Although it isn't a distributed operating system, Windows NT provides facilities to create and run distributed applications. Distributed processing used to mean that a user could print from one of several computers by sending a print job to a remote print server. Similarly, it was not uncommon for an entire computer to be used simply as a place to store shareable files, which users could retrieve and copy to local machines for processing. Now distributed processing is more sophisticated. Instead of storing large database files on a remote machine and copying them to a local machine every time a user wants to query the database, applications such as Microsoft SQL Server allow the user to submit a query request that is filled by searching and sorting operations on the remote machine. When processing is complete, only the results are returned to the user's machine. This type of client/server computing minimizes the load on the part of the system that has the smallest capacity to handle it—the network—and offloads the work to a remote processor, leaving the local processor free. The advantage of such applications is that they extend the computing capacity of a single-user workstation by exploiting the processor cycles of remote, often more powerful, computers.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">7. Andrew S. Tanenbaum, Computer Networks, 2d ed. (Englewood Cliffs, N.J.: Prentice-Hall, 1989), 2.</span></small>

This type of computing is an extension of the client/server model presented in Chapter 5, in which a client process sends a request to a server process for execution. The difference here is that the server process runs on a different computer. In Windows NT's local client/server model, the two processes use a message-passing facility called local procedure call (LPC) to communicate across their address spaces. For distributed processing, a more generic message-passing facility is needed. Assumptions about which process the message will be sent to and which computer the process is running on need to be removed from the facility. Also, because the client and the server processes are unlikely to share memory (unless they happen to be running on the same computer), the facility must assume that all data will be copied from one discrete address space to another over a network.

Client/server computing represents an application (rather than an operating system) approach to distributed processing, but it cannot succeed without proper operating system support. The operating system must supply the following to successfully implement networked client/server computing:

\- A way to create and run parts of an application on both local and remote computers

■ Application-level mechanisms for passing information between local and remote processes

■ Support for network operations, including transport facilities

Much of this chapter has been devoted to describing the third capability. The following subsections examine the first two.

## 9.4.1 Remote Procedure Call $^{8}$

A remote procedure call (RPC) facility is one that allows a programmer to create an application consisting of any number of procedures, some that execute locally and others that execute on remote computers via a network. It provides a procedural view of networked operations rather than a transport-centered view, thus simplifying the development of distributed applications.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">8. Some information in this section is based on material in Microsoft's Remote Procedure Call Programmer's Guide and Reference, portions of which are provided under license from Digital Equipment Corporation. The document was modified at Microsoft by John Murray. The figures in this section were developed by Paul Leach of Microsoft.</span></small>

Networking software is traditionally structured around an I/O model of processing. In Windows NT, for example, a network operation is initiated when an application issues a remote I/O request. The operating system processes it accordingly by forwarding it to a redirector, which acts as a remote file system. After the remote system fills the request and returns the results, the local network card interrupts. The kernel handles the interrupt, and the original I/O operation completes, returning results to the caller.

RPC takes a different approach altogether. RPC applications are like other structured applications with a main program that calls procedures or procedure libraries to perform specific tasks, as Figure 9-15 illustrates.

![](images/page_341_image_3.webp)

Figure 9-15. Application Using Libraries

The difference between RPC applications and regular applications, however, is that some of the procedure libraries in an RPC application execute on remote computers, whereas others execute locally, as shown in Figure 9-16.

To the RPC application, all the procedures appear to execute locally. In other words, instead of making a programmer actively write code to transmit computational or I/O-related requests across a network, handle network protocols, deal with network errors, wait for results, and so forth, RPC software handles these tasks automatically. And Windows NT's RPC facility can operate over any available transports loaded into the system.

To write an RPC application, the programmer decides which procedures will execute locally and which will execute remotely. For example, suppose an ordinary workstation has a network connection to a Cray supercomputer or to a machine designed specifically for high-speed vector operations. If the programmer were writing an application that manipulated large matrices, it would make sense performance-wise to offload the mathematical calculations to the remote computer by writing the program as an RPC application.

![](images/page_342_image_1.webp)

Figure 9-16. RPC Application Using Libraries

RPC applications work like this: As an application runs, it calls local procedures as well as procedures that are not present on the local machine. To handle the latter case, the application is linked to a local DLL that contains stub procedures, one for each remote procedure. The stub procedures have the same name and use the same interface as the remote procedures, but instead of performing the required operations, the stub takes the parameters passed to it and marshals them for transmission across the network. Marshaling parameters means ordering and packaging them in a particular way to suit a network link, such as resolving references and picking up a copy of any data structures that a pointer refers to.

The stub then calls RPC runtime procedures that locate the computer where the remote procedure resides, determine which transport mechanisms that computer uses, and send the request to it using local transport software. When the remote server receives the RPC request, it unmarshals the parameters (the reverse of marshaling them), reconstructs the original procedure call, and calls the procedure. When the server finishes, it performs the reverse sequence to return results to the caller. The RPC runtime is illustrated in Figure 9-17.

In addition to the RPC runtime, Microsoft's RPC facility includes a compiler, called the Microsoft Interface Definition Language (MIDL) compiler. The MIDL compiler simplifies creation of an RPC application. The programmer writes a series of ordinary function prototypes (assuming a C or C++ application) that describes the remote routines, and then places the routines in a file. He then adds to these prototypes some additional information, such as a network-unique identifier for the package of routines and a version number, plus attributes that specify whether the parameters are input, output, or both. The embellished prototypes form the developer's interface definition language (IDL) file.

![](images/page_343_image_3.webp)

Figure 9-17. RPC Runtime

Once the IDL file is created, the programmer compiles it with the MIDL compiler, which produces both client-side and server-side stub routines as well as header files to be included in the application. When the client-side application is linked to the stub routines file, all remote procedure references are resolved. The remote procedures are then installed, using a similar process, on the server machine. A programmer who wants to call an existing RPC application need only write the client side of the software and link the application to the local RPC runtime facility.

The RPC runtime uses a generic RPC transport provider interface to talk to a transport protocol. The provider interface acts as a thin layer between the RPC facility and the transport, mapping RPC operations onto the functions provided by the transport. Windows NT's RPC facility implements transport provider DLLs for named pipes, NetBIOS, TCP/IP, and DECnet. Additional transports can be supported by writing new provider DLLs. In a similar fashion, the RPC facility is designed to work with different network security facilities. Like the transport provider DLLs, security DLLs can be added between the RPC facility and the network. In the absence of other security DLLs, Windows NT's RPC software uses the built-in security of named pipes. (Section 9.4.2 describes named pipes in further detail.)

In order for one RPC facility to interoperate with RPC applications on other machines, both must use the same RPC conventions. Microsoft's RPC facility conforms to the RPC standard defined by the Open Software Foundation (OSF) in its distributed computing environment (DCE) specification. Thus, applications written using Microsoft's RPC facility can call remote procedures made available on other systems that use the DCE standard.

Most of the Windows NT networking services are RPC applications, which means that they can be called by both local processes and processes on remote computers. Thus, a remote client computer can call your server service to list shares, open files, print queues, or active users on your server, or it can call your messenger service to direct messages to you (all subject to security constraints, of course). Chuck Lenzmeier, who developed the Windows NT server, regards RPC-enabled services as one of the most noteworthy and useful features of Windows NT networking.

## 9.4.2 Named Pipes

Named pipes were originally conceived by Microsoft as a high-level interface to NetBIOS. NetBIOS did for networking applications what BIOS did for MS-DOS—it abstracted the hardware. Thus, it adopted a low-level view of network communications. Named pipes provide a more abstract (and pleasant) interface to the network. Rather than be concerned with routing, data transmission, and so forth, a programmer using named pipes can simply open a pipe and place data into it. A user of the pipe opens it and reads data from it. The cross-computer delivery is handled automatically, and one named pipe call is equivalent to many transport-level operations.

Named pipes are implemented in Windows NT by the named pipe file system driver, a pseudo-file system that stores pipe data in memory and retrieves it on demand. It acts like an ordinary file system when processing local named pipe requests or when receiving a named pipe request from a remote computer.

When a local program uses a named pipe that has a UNC (network) name, processing proceeds as for any other remote “file” request. The MUP driver intercepts the request and sends it to the redirector responsible for that network. Figure 9-18 illustrates both local and remote named pipe processing.

Named pipes, like files, are represented as file objects in Windows NT and operate under the same security mechanisms as other NT executive objects. When a local thread attempts to open a named pipe, the thread's desired access is checked against the ACL on the named pipe's file object. If no match occurs, access is denied. The named pipe facility, therefore, has built-in security. In addition, it allows one process to adopt the security context of another, a capability called impersonation. This capability allows a subsystem to take on the identity of a client process when opening a remote named pipe, for example.

Because they can exist on either local or remote computers, named pipes provide a means for client and server processes in a distributed application to communicate and share data. This interprocess communication facility hides the intermachine communication from the application. Underneath its API, the named pipe facility uses one of the lower-level transports to transmit its data. In contrast to RPC, the named pipe facility operates on an I/O-centered model and is useful for sending streams of data from one process to another.

The RPC facility can run over multiple transports using different types of security mechanisms. However, when operating over the LAN Manager network, the RPC facility uses named pipes as its network transport. By doing so, RPC operations take advantage of the built-in security that Windows NT applies to named pipes.

![](images/page_346_image_1.webp)

Figure 9-18. Client-Side Named Pipe Processing

## 9.5 Corporation-Wide Networking and Distributed Security

The standard Windows NT system comes with server capabilities built into it. The server enables workgroup operations, such as copying files between two systems or setting up a printer that several workstations can share. This type of small-scale networking is useful for small offices, home networks, or individual workstations that connect to networks over phone lines. In larger offices or labs, however, more facilities might be needed.

Earlier chapters of this book have described various facets of Windows NT security. Security is an important part of any network operation, necessary for protecting one user's data from being accessed by other users, a company's records from being tampered with by outsiders, and so on. Security, however, has some administration associated with it. For example, Chapter 5, "Windows and the Protected Subsystems," describes how users must log onto Windows NT and how their logon information is authenticated by the operating system. For a user to be recognized by the operating system, a system administrator must set up an account for the user on the system she wants to access. Windows NT stores account names and passwords in a database called the security accounts manager (SAM) database.

When a user attempts to log onto her own workstation, Windows NT checks the SAM database associated with her workstation to authenticate her password. In a small network of systems, each user operates a Windows NT workstation and each workstation has its own private database of user accounts, as Figure 9-19 illustrates.

## Network

![](images/page_347_image_4.webp)

Workstation 1 SAM 1

![](images/page_347_image_6.webp)

Workstation 2 SAM 2

![](images/page_347_image_8.webp)

Workstation 3 SAM 3

Figure 9-19. Small Network Configuration

If a particular user wants to access files (or devices) on each of the workstations, she must have a separate account on each machine. In practical terms, this means that if she changes her password and wants to keep the same one on each machine she accesses, she must update her password separately on each system.

This type of system maintenance is a nuisance for large business or corporate network installations. As the number of workstations increases, the task of administering them increases proportionally. To accommodate the needs of business networks, Cliff Van Dyke, Jim Kelly, and Jim Horne designed enhancements to Windows NT's built-in network software. Tentatively called LAN Manager for Windows NT, this software adds capabilities to the peer-to-peer networking support that exists in the Windows NT workstation.$^{9}$ It allows the creation of network domains (a more primitive version appears in LAN Manager 2.x) for simplifying the task of system administration. Figure 9-20 illustrates a sample network domain.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">9. As this book goes to press, Microsoft plans to ship this product separately from the operating system. The product is expected to contain the advanced networking capabilities described in the remainder of this section.</span></small>

![](images/page_348_image_1.webp)

Figure 9-20. Medium-Size Network Configuration

In this figure, the large circle represents a network domain in which all the computers are linked. The domain includes several workstations and several server machines; the latter are called domain controllers. When a user logs on, she selects whether to log onto an account defined at her own workstation or onto an account located in her primary domain, the domain to which her machine belongs.

If the user logs onto an account on her workstation, the local authentication software uses the information stored in the workstation's SAM database to authenticate her logon. In contrast, if the user logs onto the domain, the local authentication software sends the logon request to the domain for authentication. The primary domain controller has a SAM database that applies to the entire domain, and the backup domain controllers maintain replicated copies of the database. This convenience frees the user from acquiring accounts on each server and improves fault tolerance. If a particular domain controller goes down, the system can dynamically direct a logon request to a different server.

In Figure 9-20, the line between the workstation and the primary domain controller represents a trust relationship, a security term meaning that the workstation “trusts” the domain to determine whether the user’s logon is legitimate. A trust relationship allows Windows NT to set up a secure channel between the two systems and to access resources on the domain.

A side effect of establishing a domain is that the user can also log onto the domain from any other workstation (or server) in the domain and access her own workstation remotely. For example, if a group has established a development or testing lab of Windows NT systems, and those systems are grouped together into a domain, a user who has an account on the domain can log onto her account from any system in the lab.

The ability to create a network domain is convenient for medium-size network installations in which several servers are used by a large number of workstations. In even larger installations, such as corporation-wide networks, domains become even more valuable; they allow a company to divide its resources into several discrete units (domains) and to manage those units in a flexible manner. Figure 9-21 shows a large network configuration.

![](images/page_349_image_4.webp)

Figure 9-21. Large Network Configuration

This network contains three different domains: two for development groups (named TEAM1 and TEAM2) and one for system administrative staff (named OPERATIONS). Trusted domain relationships exist between both development domains and between the development domains and the operations domain. This structure allows a developer from TEAM1 to log onto her primary domain from a machine in the TEAM2 domain, for example. More interestingly, however, this structure allows a member of the operations group to log onto his normal account and transparently access resources in both the TEAM1 and TEAM2 domains as if they belonged to the OPERATIONS domain. Earlier LAN Manager products required operations staff to obtain an account on each domain it needed to administer, but LAN Manager for Windows NT removes this requirement. In this example, after a system administrator logs on, he can access resources on the other domains. When he connects to the TEAM1 domain, the TEAM1 security software checks whether it has a trust relationship with the OPERATIONS domain. The trust relationship exists, so the TEAM1 domain uses its secure channel to pass an implicit logon request to the OPERATIONS domain, which authenticates the user by accessing the OPERATIONS domain's SAM database. If the authentication succeeds, the system administrator can install software, perform backups, and complete other maintenance activities. This type of distributed security allows even a large organization with multiple domains to manage its resources easily while providing access to all network resources from anywhere in the network.

Although the medium and large network configurations allow users flexibility in accessing resources, each user can set up his own machine to limit others' access to it in the following ways:

By applying access control lists (ACLs) to files and other local resources that permit or deny access to individual users or groups of users

By assigning (or not assigning) privileges to individual users or groups of users

\- By explicitly allowing individuals or groups to log on in specific ways, such as one or more of these:

□ Interactive. Logging on from the keyboard

□ Network. Logging on across a network connection

☐ Services. Logging on as a service (such as the messenger service or the alerter service)

By denying privileges to an individual or a group of individuals, by assigning ACLs to local objects, and by limiting which users can log onto an individual workstation, a user maintains control over his environment. If the user wants to, he can deny everybody but himself the ability to access his machine for any reason. Reflecting its versatility, the developers sometimes refer to Windows NT's administration software as “FlexAdmin.”

In addition to domains, trusted domains, and distributed security, the LAN Manager for NT software provides disk mirroring and striping, file replication, and graphical server administration tools.

## 9.6 In Conclusion

The proliferation of large computer networks and the need for users to communicate and share centralized databases of information have elevated networking software from the realm of usefulness to the realm of necessity. By participating in one or more networks, an operating system can increase its processing power and storage capabilities, allow users to communicate and share data, and provide a richer set of capabilities to its applications than it could alone. To provide these advantages in an efficient way, Windows NT's networking software is built in, operating on an equal basis with the rest of the NT executive. Although built in, network components are not hard-wired into the system. Windows NT's flexible DLL and I/O system models allow network software to be added to and removed from the operating system dynamically.

Windows NT provides several network interfaces that allow it to be linked to different types of networks and to interact with different kinds of computer systems. The provider interface allows non-Microsoft network vendors to link to Win32 browsing and file I/O APIs; the TDI layer allows network redirectors and servers to access and use any available transport driver without modifying their code; and the NDIS layer allows transport drivers to access any vendor's network card and will give network drivers portability from Windows NT systems to the Windows virtual device driver environment.

Distributed application facilities, including RPC and interprocess communication mechanisms, allow application developers to exploit networked computers by offloading compute-intensive work to other machines or by accessing remote resources as if they were local. In addition, the LAN Manager for Windows NT product extends the networking capabilities of the standard Windows NT system to accommodate large businesswide networks with distributed security and administration facilities. With its extensive networking capabilities, Windows NT can transform a simple desktop workstation into an expansive web of computing resources.