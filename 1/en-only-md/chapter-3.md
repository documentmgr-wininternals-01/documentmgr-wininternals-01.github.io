# CHAPTER THREE

# THE OBJECT MANAGER AND OBJECT SECURITY

Object-oriented languages, user interfaces, and operating systems became hot topics among computing enthusiasts in the latter half of the 1980s. Objects were suddenly touted as a cure-all for every programming affliction. However, objects are not new. They made their first appearance in the late 1960s in programming languages such as Simula that were developed primarily to create simulation programs. Computer simulations model the behavior of real-world objects. Therefore, object-oriented programming, which provides a way to represent and manipulate both physical and abstract objects, is a natural approach in that field.

Operating systems also manipulate objects. Their objects take the form of hardware resources, such as I/O devices and memory, or software resources, such as files, processes, and semaphores. Most operating systems focus on the differences between these shared resources and manipulate each type of resource differently. Implementing them as objects, however, exploits their similarities. It concentrates all resource management in one location and provides a cohesive model for using resources.

The tour inside Windows NT begins with the NT executive and specifically with NT executive objects. It's difficult to start anywhere else because processes, threads, files, and even the Win32 subsystem (a process) are objects. Hence, understanding the NT object system provides useful insights into wide-ranging parts of the operating system.

The first section of this chapter examines the types of objects that exist in Windows NT and describes how they are used. A discussion of object structure and of how the object manager administers objects is the subject of the second section. The third section focuses on a fundamental task of the Windows NT security system: protecting objects.

## 3.1 NT Executive Objects

What is an object? In the NT executive, an object is a single, runtime instance of a statically defined object type. An object type (sometimes called an object class) comprises a system-defined data type, services that operate on instances of the data type, and a set of object attributes. If you write Win32 applications, you encounter process, thread, file, and event objects, to name a few examples. These objects are based on lower-level objects that are created and managed by the NT executive. In NT, a process is an instance of the process object type, a file is an instance of the file object type, and so on.

An object attribute is a field of data in an object that partially defines the object's state.$^{1}$ An object of type stack, for example, would have a stack pointer as one of its most important attributes. Object services, the means for manipulating objects, usually read or change the object attributes. For example, the push service for a stack object would change the value of the stack pointer.

The most fundamental difference between an object and an ordinary data structure is that the internal structure of an object is hidden from view. You must call an object service to get data out of an object or to put data into it. You cannot directly read or change data inside an object. This separates the underlying implementation of the object from code that merely uses it, a technique that allows object implementations to be changed easily over time.

The NT executive design team decided to use objects to represent system resources because objects provide a centralized means for accomplishing three important (and often irksome) operating system tasks:

■ Providing human-readable names for system resources
■ Sharing resources and data among processes
■ Protecting resources from unauthorized access

Not all data structures in the NT executive are objects. Only data that needs to be shared, protected, named, or made visible to user-mode programs (via system services) is placed in objects. Structures used by only one component of the executive to implement internal functions, for example, are not objects.

Despite its pervasive use of objects to represent shared system resources, Windows NT is not an object-oriented system in the strict sense. Most of the operating system code is written in C for portability and because development tools are widely available. C does not directly support object-oriented constructs, such as dynamic binding of data types, polymorphic functions, or class inheritance. Therefore, Windows NT's C-based implementation of objects borrows from, but does not depend on, esoteric features of particular object-oriented languages.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. Although there is a parameter called ObjectAttributes that a caller supplies when creating an object using either the Win32 API or native object services, that parameter should not be confused with the more general meaning of the term as used in this book.</span></small>

The object manager is the component of the NT executive responsible for creating, deleting, protecting, and tracking NT objects. The object manager centralizes resource control operations that otherwise would be scattered throughout the operating system. Lou Perazzoli, engineering manager and project leader for Windows NT development, and Steve Wood, a nine-year veteran programmer of Microsoft operating systems, designed the object manager and set the following implementation goals:

- Provide a common, uniform mechanism for using system resources.
- Isolate object protection to one location in the operating system so that U.S. government Class C2 security compliance can be achieved.
Establish an object-naming scheme that can readily incorporate existing objects, such as the devices, files, and directories of a file system, or other independent collections of objects.
- Create a way to charge processes for their use of objects so that a system administrator can set limits on the usage of system resources.
Establish uniform rules for object retention (that is, keeping an object available until all processes have finished using it).
Support the requirements of various operating system environments, such as the ability of a process to inherit resources from a parent process (needed by Windows and POSIX) and the ability to create case-sensitive filenames (needed by POSIX).

The following subsections present the basics of NT executive objects, including how these objects are structured and how they are used in the operating system.

## 3.1.1 Using Objects

The NT executive implements two kinds of objects: executive objects and kernel objects. Executive objects are objects implemented by various components of the NT executive. They are available to user-mode code (protected subsystems) through native NT services and can be created and manipulated either by subsystems or by the NT executive.

Kernel objects are a more primitive set of objects implemented by the NT kernel. These objects are not visible to user-mode code but are created and used only within the NT executive. Kernel objects provide fundamental capabilities, such as the ability to alter system scheduling, that can be accomplished only by the lowest layer of the operating system—the kernel. Many executive objects contain (encapsulate) one or more kernel objects. For now, we'll concern ourselves with only the user-visible object types, which are listed in Table 3-1 along with the executive components that define them.

Each Windows NT environment subsystem projects to its applications a different image of the operating system. The executive objects and object services are primitives that the environment subsystems use to construct their own versions of objects and other resources. The set of objects an environment subsystem supplies to its applications might be larger or smaller than that provided by the NT executive. Some subsystems, such as POSIX, do not support objects as objects at all. The POSIX subsystem uses executive objects and services as the basis for presenting POSIX-style processes, pipes, and other resources to its applications. Other subsystems, such as the Win32 subsystem, use NT executive objects to create their own versions of objects. The Win32 subsystem supplies to Win32 applications mutexes and semaphores, both of which are directly based on NT executive objects. In addition, the Win32 subsystem supplies named pipes and mailslots, resources that are based on NT executive file objects.

| Executive Object Type | Defined By | Represents |
| --- | --- | --- |
| Process | Process manager | A program invocation, including the address space and resources required to run the program |
| Thread | Process manager | An executable entity within a process |
| Section | Memory manager | A region of shared memory |
| File | I/O manager | An instance of an opened file or I/O device |
| Port | LPC facility | A destination for messages passed between processes |
| Access token | Security system | A tamperproof ID containing security information about a logged-on user |
| Event | Executive support services | An announcement that a system event has occurred |

Table 3-1. Executive Objects

(continued)

Table 3-1. continued

| Executive Object Type | Defined By | Represents |
| --- | --- | --- |
| Event pair | Executive support services | A notification that a dedicated client thread has copied a message to the Win32 server or vice versa (used only by the Win32 subsystem) |
| Semaphore | Executive support services | A counter that regulates the number of threads that can use a resource |
| $Mutant^2$ | Executive support services | A mechanism that provides mutual exclusion capabilities for the Win32 and OS/2 environments |
| Timer | Executive support services | A counter that records the passage of time |
| Object directory | Object manager | A memory-based repository for object names |
| Symbolic link | Object manager | A mechanism for indirectly referring to an object name |
| Profile | Kernel | A mechanism for measuring the distribution of execution time within a block of code (for performance tuning) |
| Key | Configuration manager | An index key for referring to records in the Windows NT configuration database |

This chapter focuses on executive objects, those that are provided by the NT executive. Executive objects should not be confused with the objects made available to application programs through the Win32 API, the POSIX API, or the OS/2 API.

## 3.1.1.1 File-Based Model

From a programming perspective, Windows NT looks like Windows or MS-DOS or POSIX or OS/2. Only system programmers who write an environment subsystem, a file system, a native device driver, or another specialized application are compelled to learn about executive objects and use them directly.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. The name mutant has a colorful history. Early in Windows NT's development, Dave Cutler created a kernel mutex object that implemented low-level mutual exclusion. Later he discovered that OS/2 required a version of the mutual exclusion semaphore with additional semantics, which Dave considered "brain-damaged" and which was incompatible with the original object. (Specifically, a thread could abandon the object and leave it inaccessible.) So he created an OS/2 version of the mutex and gave it the name mutant. Later Dave modified the mutant object to remove the OS/2 semantics, allowing the Win32 subsystem to use the object. The Win32 API calls the modified object mutex, but the native services retain the name mutant.</span></small>

Executive objects are typically created either by a protected subsystem in direct response to some user activity or by various components of the operating system as part of their normal operation. For example, to create a file, a Win32 application calls the Win32 API routine CreateFile(). The Win32 subsystem, in turn, calls a native NT service that creates an executive file object. When the application later reads or writes to the file, the Win32 subsystem and the NT executive use the file object to access the file.

File operations represent an atypical case in the NT object system because files are a persistent resource and are not based in memory. However, files are important because the model used in most programming languages to manipulate files is a convenient one for creating and using NT objects. The relevant characteristics of the file model are these:

In most programming languages, before you can read or write to a file, you must open it. The open operation can either open an existing file or create a new file with the name you specify. The filename can include a directory (or hierarchy of directories) in which the file is stored.
When you open a file, you specify which operations you want to perform—for example, read, write, or append to the file.
The file system opens the file and returns a file handle, which you use in subsequent operations to refer to the opened file. When you finish with the file, you close the file handle.
- Two programs share a file when they both open handles to it at the same time. Some file systems also allow applications to create temporary files, which the file system automatically deletes when all handles to them are closed.

With a few twists here and there, the Windows NT object model imitates the file model. The main differences are that the handles are called object handles and that the objects are stored in memory rather than on a physical device. The following section provides more details about the NT object model.

## 3.1.1.2 NT Object Model

Like most operating systems, Windows NT uses processes as a division of labor. Each process is allocated a set of resources that allows it to do its particular job: a thread so that it can execute programs and an address space in which to store code and data. When a thread runs, it can acquire additional resources for its process by creating objects or by opening handles to existing objects. Object handles are unique to a process and represent the process's access to system resources. They can be used to call native object services that manipulate the resources.

The Win32 subsystem is an NT process, one that acts as a server to Win32 applications. When an application calls a Win32 API routine that either directly or indirectly creates an object, the Win32 subsystem calls an NT object service. The NT object manager takes over from there, performing the following functions:

- Allocating memory for the object
- Attaching a security descriptor to the object, which specifies who is allowed to use the object and what they are allowed to do with it
- Creating and maintaining an object directory structure in which object names are stored
- Creating an object handle and returning it to the caller

All user-mode processes, including the environment subsystems, must own a handle to an object before their threads can use the object. Using handles to manipulate system resources is not a new idea. C and Pascal (and other language) runtime libraries, for example, return handles to opened files. Similarly, Win32 applications use different types of handles to control windows, the mouse cursor, and icons. In both cases, handles serve as indirect pointers to system resources; this indirection keeps application programs from fiddling directly with system data structures.

In the NT executive, object handles provide additional benefits. First, except for what they refer to, there is no difference between a file handle, an event handle, and a process handle. There is no need to remember ten different mechanisms for using ten different types of objects. Second, the object manager has the exclusive right to create handles and to locate an object that a handle refers to. This means that every user-mode action that affects an object can be scrutinized by the object manager. This gating effect lets the object manager satisfy three important Windows NT design goals:

\- It protects objects. Each time a thread uses a handle, the object manager performs a security check to validate the thread's right to use the object in the way it is attempting.

It monitors who is using an object so that it can delete temporary objects when they are no longer needed. The object manager will not delete an object while any process has a handle to it (or while the system has a pointer to it).
It monitors resource usage. Each time a thread opens an object handle, the object manager charges the thread's process for the physical memory the object uses. The resource usage of a process's threads cannot exceed the memory limits (quotas) a system administrator has assigned to the user represented by the process.

The first task, protecting objects, is the essence of the Windows NT security system. Its implementation borrows heavily from the file model and is also somewhat visible to application programs that use the Win32 API. The following offers a brief introduction to object protection within the NT executive, a topic revisited later in this chapter.

To return to the file analogy: When you open a file, you must specify whether you intend to read or to write. If you try to write to a file that is opened for read access, you get an error. Likewise, in the NT executive, when a process creates an object or opens a handle to an existing object, the process must specify a set of desired access rights—that is, what it wants to do with the object. It can request either a set of standard access rights (such as read, write, and execute) that apply to all object types or specific access rights that vary depending on the object type. For example, the process can request delete access or append access to a file object. Similarly, it might require the ability to suspend or terminate a thread object.

When a process opens a handle to an object, the object manager calls the security reference monitor, the kernel-mode portion of the security system, sending it the process's set of desired access rights. The security reference monitor checks whether the object's security descriptor permits the type of access the process is requesting.$^{3}$ If so, the reference monitor returns a set of granted access rights that the process is allowed, and the object manager stores them in the object handle it creates.$^{4}$

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">3. The Win32 subsystem allows an application process to assign a security descriptor to objects but does not require it. If the application does not assign a security descriptor, the Win32 subsystem does so on behalf of the application.</span></small>

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">4. This is a simplification of the actual storage mechanism, which is described in greater detail later in this chapter.</span></small>

Thereafter, whenever the process's threads use the handle, the object manager quickly checks whether the set of granted access rights stored in the handle corresponds to the usage implied by the object service the threads have called. For example, if the caller asked for read access to a section object but then calls a service to write to it, the service fails. How the security system determines who gets access to which objects is a topic explored in Section 3.3.

The second and third tasks that object handles facilitate—object retention and resource accounting—are described in Sections 3.2.2.1 and 3.2.2.2.

## 3.1.2 Object Structure

Every NT object is of a particular object type. The type determines the data the object contains and the native system services that can be applied to the object. To manage different objects uniformly, the object manager requires every object to contain several fields of standard information in a known location. As long as this data is present, the object manager neither knows nor cares what else is stored in the object. Each object has two parts—an object header and an object body—that separate the object's standard data from its variable data. The object manager controls the object header, and other executive components control the object bodies of the object types they create.

The object manager uses the data stored in an object's header to manage objects without regard to their type. Figure 3-1 shows the data, or attributes, that all object headers contain. Table 3-2 briefly describes the object header attributes.

![](images/page_82_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Header"] --> B["Object Name"]
  A --> C["Object Directory"]
  A --> D["Security descriptor"]
  A --> E["Quota charges"]
  A --> F["Open handle counter"]
  A --> G["Open handle database"]
  A --> H["Permanent/temporary"]
  A --> I["Kernel/user mode"]
  A --> J["Type object pointer"]
  B --> K["Type Object"]
  C --> K
  D --> K
  E --> K
  F --> K
  G --> K
  H --> K
  I --> K
  J --> K
```
</details>

Figure 3-1. Contents of an Object Header

| Attribute | Purpose |
| --- | --- |
| Object name | Makes an object visible to other processes for sharing |
| Object directory | Provides a hierarchical structure in which to store object names |
| Security descriptor | Determines who can use the object and what they can do with it |
| Quota charges | Lists the resource charges levied against a process when it opens a handle to the object |
| Open handle counter | Counts the number of times a handle has been opened to the object |
| Open handle database | Lists the processes that have opened handles to the object |
| Permanent/temporary status | Indicates whether the object's name and storage can be deleted when the object is no longer in use |
| Kernel/user mode | Indicates whether the object is available in user mode |
| Type object pointer | Points to a type object that contains attributes common to a set of like objects |

Table 3-2. Standard Object Header Attributes

The object manager provides a small set of generic services that operate on the attributes stored in an object's header and can be used on objects of any type (although some generic services don't make sense for certain objects). These generic services, some of which the Win32 subsystem makes available to Win32 applications, are listed in Table 3-3.

| Service | Purpose |
| --- | --- |
| Close | Closes a handle to an object |
| Duplicate | Shares an object by duplicating a handle and giving it to another process |
| Query object | Gets information about an object's standard attributes |
| Query security | Gets an object's security descriptor |
| Set security | Changes the protection on an object |
| Wait for a single object | Synchronizes a thread's execution with one object |
| Wait for multiple objects | Synchronizes a thread's execution with multiple objects |

Table 3-3. Generic Object Services

In addition to an object header, each object has an object body whose format and contents are unique to its object type; all objects of the same type share the same object body format. By creating an object type and supplying services for it, an executive component can control the manipulation of data in all object bodies of that type.

Every component of the NT executive can define object types, and most do. Defining an object type consists of determining what data will be stored in the body of each instance of the new type, telling the object manager the body's size so that it can allocate the proper amount of memory when objects are created, and supplying services for the new object type. For example, the process manager defines the body of process objects and provides native services that manipulate the data stored there. Similarly, the I/O manager defines the contents of a file object's body and exports services that get or set that data. The contents of various object bodies are described later in this book, along with the component of the NT executive that defines them.

## 3.1.3 Object Types

Object headers contain data that is common to all objects but that can take on different values for each instance of an object. For example, each object has a unique name and can have a unique security descriptor. However, objects also contain some data that remains constant for all objects of a particular type. For example, you can select from an object-type-specific set of access rights when you open a handle to objects of a particular type. The NT executive supplies terminate and suspend access (among others) for thread objects and read, write, append, and delete access (among others) for file objects. Another example of an object-type-specific attribute is synchronization, the ability of a thread to wait for objects of a particular type to be set to the signaled state, described shortly.

In order to save memory and reduce maintenance, the object manager sets these static, object-type-specific attributes once when creating a new object type. It uses an object of its own, called a type object, to record this data. As Figure 3-2 illustrates on the next page, a type object also links together all objects of the same type, allowing the object manager to find and enumerate them, if necessary.

![](images/page_85_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Process Type Object"] --> B["Process Object 1"]
  B --> C["Process Object 2"]
  C --> D["Process Object 3"]
  D --> E["Process Object 4"]
  E --> A
  B --> F["Central Node"]
  C --> F
  D --> F
  E --> F
```
</details>

Figure 3-2. Process Objects and the Process Type Object

Type objects can't be manipulated from user mode because the object manager supplies no services for them. However, some of the attributes they define are visible through certain native services and through Win32 API routines. The attributes stored in the bodies of type objects are described in Table 3-4.

| Attribute | Purpose |
| --- | --- |
| Object type name | The name for objects of this type (“process,” “event,” “port,” and so on) |
| Access types | The types of access a thread can request when opening a handle to an object of this type (“read,” “write,” “terminate,” “suspend,” and so on) |
| Synchronization capability | Whether a thread can wait on objects of this type |
| Pageable/nonpageable | Whether objects of this type can be paged out of memory |
| Methods | One or more routines that the object manager calls automatically at certain points in an object’s lifetime |

Table 3-4. Type Object Attributes

Synchronization, one of the attributes visible to Win32 applications, refers to a thread's ability to synchronize its execution by waiting for an object to change from one state to another. A thread can synchronize with executive process, thread, file, event, event pair, semaphore, mutant, and timer objects. Section, port, access token, object directory, symbolic-link, profile, and key objects do not support synchronization.

The last attribute in the list—methods—comprises a set of internal routines that are similar to C++ constructors and destructors, that is, routines that are automatically called when an object is created or destroyed. The NT object manager extends this idea by calling an object method in other situations as well, such as when someone opens or closes a handle to an object or when someone attempts to change the protection on an object. Some object types specify methods, while others don't, depending on how the object type is to be used. The methods (sometimes called virtual methods) are described in Section 3.2.3.

In summary, NT executive objects consist of two parts: an object header, which is controlled by the object manager, and an object body, which is controlled by the component of the operating system that creates an object type. One of the attributes in the object header is a pointer to a type object, a structure that defines static attributes for objects of the new type. Any component of the NT executive can define new object types, and each component supplies services for the object types it defines.

## 3.2 Managing Objects

As previously mentioned, the object manager provides a set of generic services that work on all object types. In addition, other components of the NT executive supply object-type-specific services for the object types they create. These services call the object manager by using internal interfaces. Hence, all services that manipulate an object must pass through the object manager on one level or another. This allows the object manager to centralize control over objects and to perform all object management tasks (or to explicitly relinquish control to a secondary object manager, if appropriate).

This section focuses on the primary functions of the object manager. How it locates objects and how it dispenses handles to them are the subjects of the first two subsections. The third subsection takes a closer look at object methods. The objects and services described are visible to user-mode subsystems, unless stated otherwise.

## 3.2.1 Object Names

An important consideration in creating a multitude of objects is devising a successful system for keeping track of them. The object manager requires the following in order to do so:

A way to distinguish one object from another
■ A method for finding and retrieving a particular object

The first requirement is served by allowing names to be assigned to objects. This is an extension of what most operating systems provide—the ability to name selected resources, files, pipes, or a block of shared memory, for example. The NT executive, in contrast, allows any resource represented by an object to have a name.

The second requirement, finding an object, is also satisfied by object names. If the object manager stores objects by name, it can find an object by looking up its name.

Object names also satisfy a third requirement, allowing processes to share objects. The NT executive's object namespace is a global one, visible to all processes in the system. One process can create an object and place its name in the global namespace, and a second process can open a handle to the object by specifying the object's name. If an object is not meant to be shared in this way, its creator need not give it a name.

To increase efficiency, the object manager does not look up an object's name each time someone uses the object. Instead, it looks up a name under only two circumstances. The first is when a process creates a named object: The object manager looks up the name to verify that it doesn't already exist before storing the new name in the global namespace. The second is when a process opens a handle to a named object: The object manager looks up the name, finds the object, and then returns an object handle to the caller; thereafter, the caller uses the handle to refer to the object. When looking up a name, the object manager allows the caller to select either a case-sensitive or a case-insensitive search, a feature that supports POSIX and other environments that use case-sensitive filenames.

Object names are global to a single computer (or to all processors on a multiprocessor computer), but they are not visible across a network. The object manager does, however, supply a hook—called a parse method—for accessing named objects that exist on other computers. For example, the I/O manager, which supplies file object services, extends the functions of the object manager to remote files. When asked to open a remote file object, the object manager calls a parse method, which allows the I/O manager to intercept the request and deliver it to a network redirector, a driver that accesses files across the network. A server process on the remote Windows NT system calls the object manager and the I/O manager on that system to find the file object and return the information back across the network. Future system extensions can exploit the same object manager hook to manage other remote objects. (The methods are described further in Section 3.2.3, and Windows NT networking is described in Chapter 9.)

## 3.2.1.1 Object Directories

In deciding how to form object names, the developers had as their primary constraint the MS-DOS and POSIX file systems, which have hierarchical naming schemes for files and file directories. In the NT executive, files and directories are represented as objects; therefore, the object manager had to understand the format of filenames in order to find file objects. It made sense, then, that object names should mimic filenames.

NT object names have some characteristics of both MS-DOS and POSIX filenames. Figure 3-3 depicts the NT object name hierarchy in tree form.

![](images/page_88_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Object Directory 1"] --> B["..."]
  A --> C["Object Directory 4"]
  C --> D["Process 2"]
  C --> E["Object Directory 5"]
  E --> F["Process 1"]
  E --> G["Event 2"]
  F --> H["..."]
  G --> I["..."]
```
</details>

Figure 3-3. Object Name Hierarchy

Notice that the root of the object name tree is an MS-DOS-style backslash (\). Leaf nodes on the tree represent individual objects, and intermediate nodes represent names of object directories. Object names are formed by starting at the root and traversing the path to an object. As in MS-DOS and OS/2, backslashes are used to separate names in the path.

The object directory object is the object manager's means for supporting this hierarchical naming structure. It is analogous to a file system directory and contains the names of other objects, possibly even other object directories. The Win32 subsystem and other subsystems, as well as components of the NT executive, can create arbitrary hierarchies of object directories in which to store the named objects they create.

Figure 3-4 on the next page shows a conceptual summary of the important, unique characteristics of the object directory object. In this diagram and in others throughout the book, object type refers to the class of objects being described. Object body attributes refers to the fields of data stored in the bodies of objects of that type. Services are the native system services that a component of the NT executive provides for manipulating the object attributes. (The attributes stored in the object headers are not shown because they are the same for objects of all types. Likewise, the generic object services, described previously, manipulate objects of all types.)

![](images/page_89_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Type"] --> B["Object Directory"]
  C["Object Body Attributes"] --> D["List of object names"]
  E["Services"] --> F["Create object directory\nOpen object directory\nQuery object directory"]
```
</details>

Figure 3-4. Object Directory Object $^{5}$

The create and open services are used to create object directories and to open handles to them. Once a thread has opened a handle (with write access) to an object directory, it can create other objects and place them in the object directory.

The query service allows a caller to scan the list of object names stored in the object directory. The object directory object maintains enough information to translate these object names into pointers to the objects themselves. The object manager uses the pointers to construct the object handles that it returns to user-mode callers.

Both kernel-mode code and user-mode code (such as subsystems) can create object directories in which to store objects. For example, the I/O manager creates an object directory named \Device, which contains the names of objects representing I/O devices.

The create, open, and query trio of object services is repeated frequently throughout the NT executive. The I/O system implements a create file service for its file objects, and the process manager implements a create process service for its process objects. Although the NT developers considered establishing a single, virtual, create object service, such a routine would have been quite complicated in C because the set of parameters required to initialize a file object, for example, differs markedly from that required to initialize a process object. A single C routine would have become more complicated as new object types were added to the system. Also, the object manager would have incurred additional processing overhead each time a thread called an object service to determine the type of object the handle referred to and to call the appropriate version of the service. For these reasons and others, the create, open, and query services are implemented separately for each object type.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">5. This depiction of an object is a simplified version of a format developed by Peter Coad and Edward Yourdon in Object-Oriented Analysis (Englewood Cliffs, N.J.: Prentice-Hall, 1990).</span></small>

## 3.2.1.2 Object Domains

The object namespace provides an umbrella under which self-contained sets of objects, called object domains, can be easily incorporated, thus allowing the object namespace to be extended. The I/O manager, for example, is a secondary object manager governing an object domain that consists of disk files, directories, and devices. The object manager allows the I/O system to tuck file system objects under a leaf node of the object manager namespace. For example, suppose you have the following directory structure on a floppy disk:

![](images/page_90_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["budget"] --> B["docs"]
  A --> C["accounts.xls"]
  A --> D["assets.xls"]
  A --> E["resume.doc"]
  A --> F["speech.doc"]
```
</details>

Within the object manager namespace, the directory structure takes the following form:

![](images/page_90_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph ObjectManager_Namespace
    Device["Device"]
    Floppy0["Floppy0"]
    HardDisk0["HardDisk0"]
  end

  subgraph FileSystem_Namespace
    budget["budget"]
    docs["docs"]
    accounts.xls["accounts.xls"]
    assets.xls["assets.xls"]
    resume.doc["resume.doc"]
    speech.doc["speech.doc"]
  end

  Device --> budget
  Device --> docs
  Device --> budgets
```
</details>

In this tree, each name represents an NT executive object. The file system namespace has been incorporated into the object namespace under the name \Device\Floppy0.

When a Microsoft Excel for Windows user attempts to open the file A:\budget\accounts.xls, the object manager opens a handle to the file object named \Device\Floppy0\budget\accounts.xls.$^{6}$ To do so, the object manager searches its namespace until it reaches the object named Floppy0, which is a special device object that has a parse method associated with it. The object manager suspends its name search and calls the parse method, passing to it the name \budget\accounts.xls. The parse method is supplied by the I/O system, which asks the correct file system to locate and open this file stored on the floppy disk. Methods are described further in Section 3.2.3.

## 3.2.1.3 Symbolic Links

In certain file systems (on some UNIX systems, for example), a symbolic link lets a user create a filename or a directory name that, when used, is translated by the operating system into a different file or directory name. It is a simple method for allowing users to indirectly share a file or the contents of a directory, creating a cross-link between different directories in the ordinarily hierarchical directory structure.

The NT object manager implements an object called a symbolic link object, which performs a similar function for object names in its object namespace. When a caller refers to a symbolic link object's name, the object manager traverses its object namespace until it reaches the symbolic link object. It looks inside the symbolic link and finds a string that it substitutes for the symbolic link name. It then restarts its name lookup. A symbolic link can occur anywhere within an object name string. Figure 3-5 summarizes the attributes and services for the symbolic link object type.

One place in which the NT executive uses symbolic link objects is in translating MS-DOS device names into Windows NT object names. In MS-DOS, a user refers to floppy and hard disk drives using the names A:, B:, C:, and so on. Moreover, the user can add new drive or pseudo-drive names by creating extra partitions on a hard disk, for example, or by defining a drive name to refer to a disk directory on another computer. Once they are created, these drive names must be visible to all processes on the system.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">6. This is a simplification of a mechanism described in the next section.</span></small>

![](images/page_92_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Type"] --> B["Symbolic Link"]
  C["Object Body Attributes"] --> D["Substitute string\nCreation time"]
  E["Services"] --> F["Create symbolic link\nOpen symbolic link\nQuery symbolic link"]
```
</details>

Figure 3-5. Symbolic Link Object

The Win32 subsystem makes drive letters protected, global data by placing them in the object manager namespace. A special object directory is created specifically for this purpose, as shown here:

![](images/page_92_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["A"] -->|"DosDevices"| C["C"]
  C -->|"DosDevices"| X["X"]
```
</details>

When the user or an application creates a new drive letter, the Win32 subsystem adds another object under the \DosDevices object directory. However, the objects that represent the actual physical devices exist elsewhere in the tree, as depicted here:

![](images/page_92_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  Device["Device"] --> Floppy0["Floppy0"]
  Device --> Floppy1["Floppy1"]
  Device --> HardDisk0["HardDisk0"]
  Device --> Partition0["Partition0"]
  Device --> Partition1["Partition1"]
  Device --> ...["..."]
```
</details>

The objects named A:, B:, C:, and so on are symbolic link objects. Each of these symbolic links contains the object name of the physical device to which the drive letter refers. So, for example, if an Excel for Windows user opens the spreadsheet stored in A:\budget\accounts.xls, the Win32 subsystem translates that name and opens a handle to the file object named \DosDevices \A:\budget\accounts.xls. To find this file object, the object manager traverses the object name tree until it reaches the object known as A: and discovers that this object is a symbolic link. It checks the contents of the symbolic link object, finding the string \Device\Floppy0 stored inside, as shown here:

![](images/page_93_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Device"] --> B["Floppy0"]
  D["DosDevices"] --> B
  B --> C["budget"]
  C --> D
  D --> A
  A -.-> B
  A -.-> D
  D -.-> A
```
</details>

The object manager takes the string stored in the symbolic link object and appends the remainder of the original string to it (\Device\Floppy0 plus \budget\accounts.xls). Then it restarts the search for the file object from the top of the tree.

Symbolic links allow a subsystem (or other code) to create aliases for executive objects, which the subsystem can change as its needs change. Furthermore, a subsystem can realize performance gains by storing global data, such as drive names, directly in the NT executive rather than in the subsystem's address space. The topic of subsystem performance is discussed further in Chapter 5, “Windows and the Protected Subsystems.”

## 3.2.2 Object Handles

Although object names are important for storing objects and for object sharing, they aren't used often. A process specifies an object's name when it first creates the object or when it opens a handle to it. Thereafter, the process uses the object handle. Referring to an object by its handle is faster than using its name because the object manager can skip the name lookup and find the object directly.

An NT object handle is an index into a process-specific object table. A process's object table contains pointers to all the objects that the process has opened a handle to. Processes acquire handles to objects by creating an object, by opening a handle to an existing object, by inheriting a handle from another process, or by receiving a duplicated handle from another process. Figure 3-6 illustrates the relationship between a process and its object table.

![](images/page_94_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Process A"] --> B["Object Table"]
  B --> C["Thread A"]
  B --> D["Thread B"]
  B --> E["File A"]
```
</details>

Figure 3-6. Object Table Structure

Each entry in the object table contains the corresponding handle's granted access rights and its inheritance designation—that is, whether processes created by this process will get a copy of the handle in their object tables. Although the term handle, strictly speaking, refers only to the index into the table, the developers use handle to refer also to the data stored in the corresponding table entry.

Two processes share an object when they both open handles to it. The two handles are unique, as illustrated in Figure 3-7 on the next page.

The creator of an object decides whether handles to the object can be inherited from one process by the processes it creates. This feature supports those environments, including Win32 and POSIX, that allow resource inheritance.

When a process terminates, the process object becomes a candidate for deletion from the system (dependent on whether any other process is still using it, as will be described shortly). Before deleting a process object, the object manager calls the delete method for process objects, which closes all the handles in the process's object table. (See Section 3.2.3 for more information.)

![](images/page_95_image_2.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Process_A["Process A"]
  A1["Process A"] --> B1["Handle 1"]
  B1 --> C1["Handle 2"]
  B1 --> C2["Handle 3"]
  C1 --> D1["Thread A"]
  C2 --> D2["Thread B"]
  C2 --> E1["Event A"]
  end

  subgraph Process_B["Process B"]
  B2["Process B"] --> C2["Handle 1"]
  C2 --> D2["Handle 2"]
  D2 --> E2["Thread B"]
  end

  Process_A ==> Process_B
  Process_B ==> Event_A
```
</details>

Figure 3-7. Sharing an Object

## 3.2.2.1 Object Retention

Because all user-mode processes that access an object must first open a handle to it, the object manager can easily track how many of these processes, and even which ones, are using an object. Tracking these handles represents the first step in implementing object retention—that is, retaining temporary objects only as long as they are in use and then deleting them.

The object manager implements object retention in two phases. The first phase is called name retention, and it is controlled by the number of open handles that exist to an object. Every time a process opens a handle to an object, the object manager increments the open handle counter in the object's header. (Refer to Figure 3-1 on page 57.) As processes finish using the object and close their handles to it, the object manager decrements the counter. When the counter drops to zero, the object manager deletes the object's name from its global namespace. This prevents new processes from opening a handle to the object. (Permanent object names are not deleted because these objects represent entities, such as physical devices, that remain in place even when no process is using them. The operating system must change permanent objects into temporary objects before it can delete them.)

The second phase of object retention is to stop retaining objects (that is, to delete them) when they are no longer in use. Because the operating system usually accesses objects by using pointers instead of handles, the object manager must also record how many object pointers it has dispensed to operating system processes. It increments a reference count for an object each time it gives out a pointer to the object; when operating system threads finish using the pointer, they call the object manager to decrement the object's reference count. So even after an object's open handle counter reaches zero, the object's reference count might remain positive, indicating that the operating system is still using the object. Ultimately, the reference count also drops to zero. When this happens, the object manager deletes the object from memory.

Because of the way object retention works, an application can ensure that an object and its name remain in memory simply by keeping a handle open to the object. Programmers who write applications that contain two or more cooperating processes need not be concerned that one process might delete an object before the other process has finished using it. In addition, closing an application's object handles will not cause an object to be deleted if the operating system is still using it. For example, one process might create a second process to execute a program in the background; it then immediately closes its handle to the process. Because the operating system needs the second process to run the program, it maintains a reference to its process object. Only when the background program finishes executing does the object manager decrement the second process's reference count and then delete it.

## 3.2.2.2 Resource Accounting

Resource accounting, like object retention, is closely related to the use of object handles. If an object has a positive open handle count, it indicates that some process is using that resource. It also indicates that some process is being charged for the memory the object occupies. When an object's handle count drops to zero, the process that was using the object should no longer be charged for it.

Many operating systems use a quota system to limit processes' access to system resources. However, the types of quotas imposed on processes are sometimes diverse and complicated, and the code to track the quotas is spread throughout the operating system. For example, in some operating systems, an I/O component might record and limit the number of files a process can open, whereas a memory component might impose a limit on the amount of memory a process's threads can allocate. A process component might limit a user to some maximum number of new processes she can create or a maximum number of threads within a process. Each of these limits is tracked and enforced in different parts of the operating system.

In contrast, the NT object manager provides a central facility for resource accounting. Every user is assigned quota limits that restrict the amount of system memory her processes can collectively use. Likewise, each object header contains an attribute called quota charges that records how much the object manager subtracts from a process's allotted quota when a thread in the process opens a handle to the object. A process's threads can open many handles during their lifetimes, and the object manager subtracts the specified amount from their process's quota every time. If a user's processes open too many handles and exhaust the user's quota, their threads must close some object handles before they can open any more. The object manager, therefore, limits a process's (and ultimately, a user's) use of resources by monitoring the amount of memory occupied by objects that the process has opened handles to. (In addition to the object-based quotas, the NT process manager imposes a quota on the amount of processor time each user's processes can use.)

## 3.2.3 Object Methods

The object manager exploits the similarities of objects so that it can manage them uniformly. However, objects also have their differences, some of them significant. The object manager would have to be much bigger and more complicated if it were to accommodate the idiosyncrasies of all the different object types. It would also have to change if a new object type were added to the system in the future. To prevent this, the object manager supplies hooks that other NT executive components can use to perform tasks unique to their object types. These hooks are called object methods.

When an executive component creates a new object type, it can register one or more methods with the object manager. Thereafter, the object manager calls the methods at well-defined points in the lifetime of objects of that type, usually when an object is created, deleted, or modified in some way. The methods that the object manager supports are listed in Table 3-5.

An example of the use of a close method occurs in the I/O system. The I/O manager registers a close method for the file object type, and the object manager calls the close method each time it closes a file object handle. This close method checks whether the process that is closing the file handle owns any outstanding locks on the file and, if so, removes them. Checking for file locks is not something that the object manager itself could or should do.

The object manager calls a delete method, if one is registered, before it deletes a temporary object from memory. The virtual memory (VM) manager, for example, registers a delete method for the section object type that frees the physical pages being used by the section. It also verifies that any internal data structures the VM manager has allocated for a section are deleted before the section object is deleted. Once again, this is work the object manager cannot do because it knows nothing about the internal workings of the VM manager. Delete methods for other types of objects perform similar functions.

| Method | When Method Is Called |
| --- | --- |
| Open | When an object handle is opened |
| Close | When an object handle is closed |
| Delete | Before the object manager deletes an object |
| Query name | When a thread requests the name of an object, such as a file, that exists in a secondary object domain |
| Parse | When the object manager is searching for an object name that exists in a secondary object domain |
| Security | When a process reads or changes the protection of an object, such as a file, that exists in a secondary object domain |

Table 3-5. Object Methods

The parse method (and similarly, the query name method) allows the object manager to relinquish control of finding an object to a secondary object manager. The secondary object manager finds an object that exists outside the object manager namespace in a different object domain. The I/O system provides the simplest example. Take another look at a figure that appeared earlier.

![](images/page_98_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  subgraph ObjectManager_Namespace
    Device["Device"]
    Floppy0["Floppy0"]
    HardDisk0["HardDisk0"]
  end

  subgraph FileSystem_Namespace
    budget["budget"]
    docs["docs"]
    accounts.xls["accounts.xls"]
    assets.xls["assets.xls"]
    resume.doc["resume.doc"]
    speech.doc["speech.doc"]
  end

  Device --> budget
  Device --> docs
  Floppy0 -.-> budget
  Floppy0 -.-> docs
  budget --> accountsXls["accounts.xls"]
  budget --> assetsXls["assets.xls"]
  budget --> resumeDoc["resume.doc"]
  budget --> speechDoc["speech.doc"]
```
</details>

The object named Floppy0 is a device object, a special object type defined and used by the I/O system. In the object manager namespace, the device object represents a launching point into a file system's object domain, one that the object manager knows nothing about.

When the I/O system created the device object type, it registered a parse method for it. When the object manager looks up an object name, it suspends its search when it encounters an object in the path that has an associated parse method. The object manager calls the parse method, passing to it the remainder of the object name it is looking for.

For example, when a process opens a handle to the object named \Device\Floppy0\docs\resume.doc, the object manager traverses its name tree until it reaches the device object named Floppy0. It sees that a parse method is associated with this object, and it calls the method, passing to it the rest of the object name it was searching for—in this case, the string \docs\resume.doc. The parse method for device objects is an I/O routine. The routine takes the name string and passes it to the appropriate file system, which finds the file on the disk and opens it.

The symbolic link objects described in Section 3.2.1.3 are also translated by a parse method. The symbolic link object type has a parse method associated with it. The method takes one name, substitutes another name for it, and then calls the object manager to restart its search for the object. (If the new name also contains a symbolic link object name, the parse method is called again.)

The security method, which is used by the I/O system, is similar to the parse method. It is called whenever a thread tries to change the security information protecting a file. This information is different for files than for other objects because security information is stored in the file itself rather than in memory. The I/O system, therefore, must be called in order to find the security information and change it.

## 3.3 Protecting Objects

Although naming, sharing, and accounting for system resources in a uniform way are all good reasons for the NT executive to use an object model, probably the most important reason is to ensure that Windows NT is a secure operating system.

Operating system security is a battle fought on many fronts. A secure multiuser system must protect one user's files, memory, and other resources from other users. It must protect the operating system's data, files, and memory from user programs. It should monitor attempts to bypass its security features, and so on. The U.S. Department of Defense has identified features of an operating system that make it secure. These features are categorized into seven levels of security, each one more stringent than the last. $^{7}$

At the Class C2 level, the initial target for Windows NT, the following features must be present:

A secure logon facility requires users to identify themselves by entering a unique logon identifier and a password before they are allowed access to the system.
Discretionary access control allows an owner of a resource to determine who can access the resource and what they can do to it. The owner does this by granting access rights to a user or a group of users.
Auditing provides the ability to detect and record important security-related events or any attempt to create, access, or delete system resources. It uses logon identifiers to record the identity of the user who performed the action.
■ Memory protection prevents anyone from reading information written by someone else after a data structure has been released back to the operating system. Memory is reinitialized before it is reused.

Not all Windows NT installations will require all the security mechanisms that the system provides. The security system, therefore, allows a system administrator to streamline the logon sequence, for example, or to adjust whether information is collected in an audit log and, if so, how much.

Facilities that are extremely security conscious, such as military installations, require an even higher level of security than Windows NT initially provides. Therefore, Windows NT is designed to evolve toward Class B2 security, a level known as Mandatory Access Control, in which each user is assigned a security clearance level and is prevented from giving lower-level users access to protected resources. For example, in secure U.S. government facilities, one user might have a “Secret” security clearance and another a “Top Secret” security clearance. Mandatory access control ensures that the user with the “Top Secret” clearance can never allow the former user access to any “Top Secret” information, even by using discretionary access control. Similarly, B2 security requires the recognition of “compartments,” the separating of groups of users from one another. This type of protection is useful in industries such as financial security exchanges, in which inappropriate access to stock offerings or mergers might create conflicts of interest.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">7. Department of Defense Trusted Computer System Evaluation Criteria, DOD 5200.28-STD (December 1985).</span></small>

The Windows NT security system is multifaceted, but protecting objects is the essence of discretionary access control and auditing (and later, of mandatory access control). The idea behind Windows NT security is to create a gate through which every user of system resources must pass. Because all system resources that can be compromised are implemented as objects, the NT object manager becomes the gate. One need not poke around in numerous dark corners of the operating system to validate the integrity of Windows NT's security system; the critical security-related operations can be found in a central location.

The following subsections examine object protection from two perspectives: first, verifying the identity of users and, second, controlling which users can access which objects.

## 3.3.1 Access Tokens

In order to control who can manipulate an object, the security system must first be sure of each user's identity. Therefore, the first line of protection in Windows NT is the requirement that every user log onto the system.

As Chapter 2, “System Overview,” described, an integral protected subsystem, the security subsystem, is responsible for authenticating users—that is, for verifying that the logon information a user supplies matches the information stored in a security database. After the security subsystem determines that a logon is authentic, it constructs an object that it permanently attaches to the user’s process. This object is called an access token, and it serves as the process’s official identity card whenever it tries to use a system resource. A sample access token is depicted in Figure 3-8.

The first attribute shown in this example is the user's personal security ID, an identifier that usually corresponds to the user's logon name. In large installations, a security ID might also incorporate the name of the user's division or department (for example, ENGINEERING\_MARYH). Group security IDs are formed from lists of user IDs. The second attribute shown in Figure 3-8 is the list of groups to which MARYH belongs. Windows NT defines several standard group identifiers that are included in MARYH's token.

![](images/page_101_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Security ID:\nGroup IDs:\nPrivileges:\nDefault owner:\nPrimary group:\nDefault ACL:\nMARYH\nTEAM1\nLOCAL\nINTERACTIVE\nWORLD\nNone\nMARYH\nTEAM1"] --> B["ACE"]
  B --> C["ACE"]
  C --> D["ACE"]
```
</details>

Figure 3-8. Sample Access Token

When a process tries to open a handle to an object, the object manager calls the security reference monitor. The security reference monitor gets the token associated with the process and uses its security ID and list of groups to determine whether the process can access the object.

A small number of security-sensitive system services (such as create token) are also protected from use. The privileges attribute lists any of these special services that a user can call. Most users have no privileges.

The user who creates an object generally becomes its owner and can decide who else can use it. The access token's default access control list (ACL) attribute is an initial list of protections applied to the objects the user creates. The primary group attribute provides the capability to collect security IDs into groups for organizational purposes, a feature of several operating system environments, including POSIX.

Details about security IDs and ACLs are explained in the next section. For now, look at Figure 3-9, which summarizes the attributes and services applicable to access token objects.

In addition to the create, open, and query services, the set token service also appears. Setting attributes in an object is a common service that is provided for many NT executive objects. The remaining three services are intended for use primarily by security administration software.

![](images/page_102_image_7.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Type"] --> B["Access Token"]
  A --> C["Security ID\nGroup IDs\nPrivileges\nDefault owner\nPrimary group\nDefault ACL"]
  D["Object Body Attributes"] --> E["Create token\nOpen token\nQuery token information\nSet token information\nDuplicate token\nAdjust token privileges\nAdjust token groups"]
  F["Services"] --> E
  F --> E
```
</details>

Figure 3-9. Access Token Object

## 3.3.2 Access Control Lists

All objects, including files, threads, events, and even access tokens, are assigned security descriptors when they are created.$^{8}$ The main feature of a security descriptor is a list of protections that apply to the object, called an access control list (ACL). The owner of an object, usually the user who creates it, has discretionary access control over the object and can change the object's ACL to allow others to access the object or to disallow them from accessing it. Figure 3-10 is a simplified picture of a file object and its ACL.

![](images/page_103_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Header"] --> B["File Object"]
  B --> C["Security Descriptor"]
  C --> D["Allow DAVEC Read Data"]
  D --> E["Allow TEAM1 Read Data Write Data"]
  E --> F["Allow WORLD File Execute"]
  subgraph Access Control List
    direction TB
    G["ACE"]
    H["ACE"]
    I["ACE"]
  end
```
</details>

Figure 3-10. Access Control List (ACL)

Each entry in an ACL is known as an access control entry (ACE). An ACE contains a security ID and a set of access rights. A user with a matching security ID might be allowed the listed access rights, denied them, or allowed them with auditing. The accumulation of access rights granted by individual ACEs forms the set of access rights granted by an ACL.

Suppose you attempt to list a file, for example. If the file object's ACL contains an ACE with your security ID or one of your group IDs in it, and if that ACE contains the access right called read data, you are allowed to list the file. In addition, if the operation you are attempting is a privileged operation, such as create token, you must have the privilege to create an access token. Otherwise, accessed is denied.

As shown in Figure 3-10, an ACE can also be created for a group security ID. DAVEC has read access to the file object, the members of group TEAMI have read and write access, and all other users have execute access.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">8. There are exceptions. Only objects that can be shared by more than one process are required to have a security descriptor. This group includes all named objects plus all named and unnamed process, thread, and token objects.</span></small>

To determine which ACL to assign to a new object, the security system applies one of three mutually exclusive rules, in the following order:

1. If a caller explicitly provides an ACL when creating the object, the security system applies that ACL to the object.
2. If a caller does not supply an ACL and the object has a name, the security system looks at the ACL on the object directory in which the new object name is stored. Some of the object directory's ACEs might be marked "inherit," meaning that they should be applied to new objects created in the object directory. If any of these inheritable ACEs are present, the security system forms them into an ACL, which it attaches to the new object.
3. If neither of the first two cases occurs, the security system retrieves the default ACL from the caller's access token and applies it to the new object.

In addition to an ACL, an object's security descriptor contains a field that regulates auditing of the object. Auditing refers to the security system's ability to “spy” on selected objects and their users and to generate messages or alarms when someone attempts a restricted operation on an object. For example, the security system can audit attempts to read or modify a system-owned file. If someone tries to change the file, the security system writes a message to the audit log, identifying the user by security ID. The system manager can generate security reports that retrieve information from the log. For highly secure systems, the security system is even designed to generate an audible or a visible alarm on a security administrator's machine when the action occurs. Auditing can help reduce the risk of computer tampering.

## 3.3.3 Putting It All Together

An access token identifies a process (and its threads) to the operating system, whereas a security descriptor enumerates which of these processes (or groups of processes) can access an object. When a thread opens a handle to an object, the object manager and the security system put this information together to determine whether the caller should be given the handle it is requesting.

Figure 3-11 on the next page illustrates what happens when user LEES opens a handle, requesting synchronize access to an event object.

![](images/page_105_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Security_Token["Security Token"]
    A["Security ID: LEES\nGroup IDs: TEAM1\nTEAM2\nLOCAL\nINTERACTIVE\nWORLD\nPrivileges: None"] -.-> B["Allow LEES Synchronize Modify State"]
  end

  subgraph Event_Object["Event Object"]
  C["Security Descriptor"] --> D["Allow LEES Synchronize Modify State"]
  E["Deny TEAM2 Synchronize Modify State"] --> F["Allow TEAM1 Synchronize"]
  end

  subgraph Access_Control_List["Access Control List"]
    G["Allow LEES Synchronize Modify State"]
    H["Allow TEAM1 Synchronize"]
    I["Deny TEAM2 Synchronize Modify State"]
  end

  D --> H
  H --> I
```
</details>

Figure 3-11. Checking an Object's Protection

When checking an ACL, the security system proceeds through the list from first ACE to last. When it finds the security or group ID of the caller, it stops its search and checks whether the ACE allows the type of access the user is attempting. If it finds an ACE that allows the access, it stops searching and returns a handle to the caller. If it reaches the end of the list without finding the security or group ID of the caller, the caller's request is denied.

In Figure 3-11, the event object's ACL allows LEES synchronize access in its first entry. Because LEES requested synchronize access, the security system immediately stops its search, and the object manager returns to LEES a handle that contains synchronize access to the event. Notice that the third ACE explicitly denies LEES synchronize access, based on her membership in TEAM2. However, because of the order of the ACEs in this access control list, the third ACE is ignored in this case. (This is a somewhat artificial example because the system generally places ACEs that deny access at the beginning of the list.)

It would not be efficient for the security system to make this check every time a process uses a handle. An ACL can have many entries, a process can access many objects during its lifetime, and numerous processes can be active at any time. Therefore, the check takes place only when a handle is opened, not each time the handle is used. (Note that since kernel-mode code uses pointers rather than handles to access objects, the access check is not performed when the operating system uses objects. In other words, the NT executive “trusts” itself in a security sense.)

The next time LEES uses the event handle, the object manager simply compares the granted access (synchronize) stored in the handle with the type of access implied by the service she has called. If she calls a wait service, the call will succeed. If she calls set event, however, the service will fail. In order to call set event, either she must have opened the first handle requesting both synchronize and modify-state access or she must now open a new handle and request modify-state access.

Note that once a process successfully opens a handle, the access rights that have been granted cannot be revoked by the security system, even if the object's ACL changes. The old handle is essentially grandfathered in because the developers decided efficient security checks were more important than the ability to revoke granted access rights. The latter capability would have required a complete security check each time a handle is used, rather than only when the handle is originally created as the current design specifies. The performance improvement achieved by storing granted access rights directly in handles is significant, especially for objects with long ACLs attached.

## 3.4 In Conclusion

NT executive objects represent a unifying theme in Windows NT. They provide a basis for managing system resources uniformly. They also serve as a focal point for important tasks such as naming, sharing, and protecting resources. In addition, they supply a set of primitives that environment subsystems use to implement their versions of objects and object-like resources. Each environment subsystem uses executive objects to provide the facilities and resources that its client applications expect.

The user-mode objects presented in this chapter are based on a set of more primitive objects implemented by the NT kernel. The discussion of kernel objects and their capabilities is deferred until Chapter 7, “The Kernel.” In the next chapter, we’ll examine two special objects that are integral to Windows NT’s functioning: processes and threads.