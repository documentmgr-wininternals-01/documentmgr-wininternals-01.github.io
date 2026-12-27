# CHAPTER FOUR

# PROCESSES AND THREADS

Under early versions of MS-DOS, users could run only one program at a time. They ran a program, waited for it to finish, and then ran another one. Under Windows, however, users can execute more than one program at a time or even multiple copies of the same program at the same time. This change highlights a subtle distinction that is important to this chapter: the difference between a program and a process. A program is a static sequence of instructions, whereas a process is the dynamic invocation of a program along with the system resources required for the program to run.

A process represents a unit of resource ownership and work to be done. It's an operating system's means of organizing the many tasks it must perform. The operating system allocates a portion of the computer's resources to each process and ensures that each process's program is dispatched for execution in an orderly and timely way.

Operating systems generally have a body of code that manages the creation and deletion of processes and the relationships between processes. This code is referred to as the process structure and in Windows NT is implemented by the process manager. Mark Lucovsky, a Windows NT developer who has written process structure components for both a UNIX system and an object-based operating system, designed and wrote the NT executive's process manager. He identifies its fundamental goal in a single sentence: to provide a set of native process services that environment subsystems can use to emulate their unique process structures. This goal evolved with the Windows NT objective of providing multiple operating system environments that run in user mode.

Different operating systems implement processes in different ways. Processes vary in how they are represented (their data structures), how they are named, how they are protected, and the relationships that exist among them. Native NT processes have several characteristics that differ from processes in other operating systems:

- NT processes are implemented as objects and are accessed using object services.
An NT process can have multiple threads executing within its address space.
- Both process objects and thread objects have built-in synchronization capabilities.
The NT process manager maintains no parent/child or other relationships among the processes it creates.

This chapter examines the nature of processes in general and the structure of NT executive processes in particular. It begins by defining a process and then examines how NT's process manager implements its version of a process. An introduction to threads follows, including discussion about why threads are needed, the terminology relating to threads, and how the NT process manager implements threads. The chapter closes with a description of the relationship between the NT executive's version of processes and the version of processes that NT environment subsystems make available to application programs.

## 4.1 What Is a Process?

At the highest level of abstraction, a process comprises the following:

An executable program, which defines initial code and data
A private address space, which is a set of virtual memory addresses that the process can use
System resources, such as semaphores, communication ports, and files, that the operating system allocates to the process as the program executes

In Windows NT, a process must include a fourth element before it can do any work:

At least one thread of execution

A thread is the entity within a process that the NT kernel schedules for execution. Without it, the process's program cannot run.

The following subsections look at processes in more detail, examining first a process's address space and then its resources. A subsequent section explores the topic of threads.

## 4.1.1 Address Space

Common sense dictates that one process should be prevented from wielding unlimited control over other processes. Using a virtual memory system is one way in which Windows NT accomplishes this. With virtual memory, programmers (and the processes they create) have a logical view of memory that does not correspond to its physical layout. See Figure 4-1.

Each time a process uses a memory address, the virtual memory system translates the address into a physical address. It also prevents processes from directly accessing virtual memory occupied by other processes or by the operating system. To execute operating system code or to access operating system memory, a thread must be running in the unrestricted processor mode called kernel mode. However, most processes are user-mode processes—that is, processes whose threads run primarily in the restricted processor mode called user mode.

![](images/page_110_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Virtual Address Space
  A["Programmer 1 View"] --> B["System (2 GB)"]
  A --> C["User 1 (2 GB)"]
  B --> D["Nonpaged System"]
  B --> E["User 2"]
  B --> F["Free"]
  B --> G["User 1"]
  B --> H["User 2"]
  C --> I["System"]
  C --> J["User 1"]
  C --> K["System"]
  C --> L["User 3"]
  C --> M["Free"]
  end

  subgraph Physical Memory Snapshot
  D --> N["Nonpaged System"]
  E --> O["User 2"]
  O --> P["Free"]
  G --> Q["User 1"]
  G --> R["User 2"]
  H --> S["..."]
  H --> T["..."]
  I --> U["System"]
  I --> V["User 1"]
  I --> W["System"]
  I --> X["User 3"]
  I --> Y["Free"]
  end

  subgraph Virtual Address Space
    B -.-> Z["00000000h"]
    Z -.-> AA["00000000h"]
    Z -.-> AB["FFFFFFh"]
    Z -.-> AC["00000000h"]
    Z -.-> AD["FFFFFFh"]
    Z -.-> AE["00000000h"]
    Z -.-> AF["FFFFFFh"]
    Z -.-> AG["00000000h"]
    Z -.-> AH["FFFFFFh"]
    Z -.-> AI["00000000h"]
    Z -.-> AJ["FFFFFFh"]
    Z -.-> AK["00000000h"]
    Z -.-> AL["FFFFFFh"]
    Z -.-> AM["00000000h"]
    Z -.-> AN["FFFFFFh"]
    Z -.-> AO["00000000h"]
    Z -.-> AP["FFFFFFh"]
    Z -.-> AQ["00000000h"]
    Z -.-> AR["FFFFFFh"]
    Z -.-> AS["00000000h"]
    Z -.-> AT["FFFFFFh"]
    Z -.-> AU["00000000h"]
    Z -.-> AV["FFFFFFh"]
    Z -.-> AW["00000000h"]
    Z -.-> AX["FFFFFFh"]
    Z -.-> AY["System (2 GB)"]
    Z -.-> AZ["User 3 (2 GB)"]
    Z -.-> AC["FFFFFFh"]
    Z -.-> AD["System (2 GB)"]
    Z -.-> AE["User 3 (2 GB)"]
    Z -.-> AF["FFFFFFh"]
    Z -.-> AG["System (2 GB)"]
    Z -.-> AH["User 3 (2 GB)"]
    Z -.-> AI["FFFFFFh"]
    Z -.-> AJ["System (2 GB)"]
    Z -.-> AK["User 3 (2 GB)"]
    Z -.-> AL["FFFFFFh"]
    Z -.-> AM["System (2 GB)"]
    Z -.-> AN["User 3 (2 GB)"]
    Z -.-> AO["FFFFFFh"]
    Z -.-> AP["System (2 GB)"]
    Z -.-> AQ["User 3 (2 GB)"]
    Z -.-> AL["FFFFFFh"]
    Z -.-> AM["System (2 GB)"]
    Z -.-> AN["User 3 (2 GB)"]
    Z -.-> AO["FFFFFFh"]
    Z -.-> AP["System (2 GB)"]
    Z -.-> AQ["User 3 (2 GB)"]
    Z -.-> AL["FFFFFFh"]
    Z -.-> AM["System (2 GB)"]
```
</details>

Figure 4-1. Virtual Memory Versus Physical Memory

A user-mode thread gains access to the operating system by calling a system service. When the thread calls the service, the processor traps it and switches its execution from user mode to kernel mode. The operating system takes control of the thread, validating the arguments the thread passed to the system service and then executing the service. The operating system switches the thread back to user mode before returning control to the user's program. In this way, the operating system protects itself and its data from perusal and modification by user processes.

This chapter focuses on user-mode processes, which represent the majority of processes in the Windows NT system at any given time. Application programs run in user mode, but so do Windows NT's protected subsystems. The latter are user-mode server processes that provide important operating system capabilities. They are implemented as servers to simplify the base operating system and to make it extensible. The subsystems run in user mode so that each one's address space is protected from application processes and from other subsystems. (See Chapter 5 for more information.)

## 4.1.2 Collection of Resources

In addition to a private address space, each process has a diverse set of system resources attached to it. Figure 4-2 shows a typical process and its resources.

![](images/page_111_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Access Token"] --> B["Process"]
  B --> C["Object Table"]
  C --> D["Thread x"]
  C --> E["File y"]
  C --> F["Section z"]
  B --> G["Virtual Address Space Description"]
  G --> H["Output"]
```
</details>

Figure 4-2. A Process and Its Resources

At the top of the diagram is the process's access token, which was described in Chapter 3, “The Object Manager and Object Security.” Notice that the token object is directly attached to the process by the operating system. If the process needs to get information about its access token or perhaps change some of its attributes, the process must open a handle to its token object. The security system determines whether it can do so. This particular process has not opened a handle to its access token; hence, there is no arrow extending from the object table to the access token.

Below the access token is a series of data structures the virtual memory (VM) manager has created to keep track of the virtual addresses the process is using. The process cannot read or alter these structures directly; the VM manager creates and modifies them indirectly as the program allocates memory. (These data structures are described in more detail in Chapter 6, “The Virtual Memory Manager.”)

The process's object table is shown at the bottom of the figure. The process has opened handles to its one thread, to a file, and to a section of shared memory. (The virtual address description records the virtual addresses occupied by the thread's stack and the section object, as indicated by the arrows from the virtual address description to those objects.)

In addition to the tangible resources shown in the figure, each process has a set of resource quota limits that restrict how much memory its threads can use for opening handles to objects. Each process also has a base execution priority and a default processor affinity, topics described later in this chapter.

## 4.1.3 Process Object

In the NT executive, processes are simply objects created and deleted by the object manager. The process object, like other objects, contains a header that the object manager creates and initializes. The header stores standard object attributes, such as the process object's security descriptor, the process's name (if it has one for sharing purposes), and the object directory in which its name is stored, if applicable.

The process manager defines the attributes stored in the body of process objects and also supplies system services that retrieve and change these attributes. The attributes and services for process objects are illustrated in Figure 4-3 on the next page.

Notice that the object table and the address space description are not listed as part of the process object. This is because although they are attached to the process object, they cannot be modified directly by user-mode processes. The figure depicts only data that user-mode code can read or set by calling process object services. Table 4-1 on the next page summarizes the attributes of the process object.

![](images/page_113_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Type"] --> B["Process"]
  A --> C["Object Body Attributes"]
  C --> D["Process ID\nAccess token\nBase priority\nDefault processor affinity\nQuota limits\nExecution time\nI/O counters\nVM operation counters\nException/debugging ports\nExit status"]
  D --> E["Services"]
  E --> F["Create process\nOpen process\nQuery process information\nSet process information\nCurrent process\nTerminate process\nAllocate/free virtual memory\nRead/write virtual memory\nProtect virtual memory\nLock/unlock virtual memory\nQuery virtual memory\nFlush virtual memory"]
```
</details>

Figure 4-3. Process Object

| Attribute | Purpose |
| --- | --- |
| Process ID | A unique value that identifies the process to the operating system |
| Access token | An executive object containing security information about the logged-on user represented by this process |
| Base priority | A baseline execution priority for the process's threads |
| Default processor affinity | The default set of processors on which the process's threads can run |
| Quota limits | The maximum amount of paged and nonpaged system memory, paging file space, and processor time a user's processes can use |

Table 4-1. Process Object Attributes

(continued)

Table 4-1. continued

| Attribute | Purpose |
| --- | --- |
| Execution time | The total amount of time all threads in the process have executed |
| I O counters | Variables that record the number and type of I O operations the process's threads have performed |
| VM operation counters | Variables that record the number and type of virtual memory operations the process's threads have performed |
| Exception/ debugging ports | Interprocess communication channels to which the process manager sends a message when one of the process's threads causes an exception |
| Exit status | The reason for a process's termination |

Several of the process object attributes impose constraints on the threads that execute within the process. For example, on a multiprocessor computer, the processor affinity might restrict the process's threads to running on a subset of the available processors. Similarly, the quota limits regulate how much memory, paging file space, and execution time the process's threads can collectively use.

The process's base priority helps the NT kernel regulate the execution priority of threads in the system. The priority of individual threads varies but always stays within range of their process's base priority. Environment subsystems can use the process object's base priority to influence which process's threads are selected first by the NT kernel. For example, the Win32 subsystem calls NT services to raise the base priority of the foreground application process and lower the base priority of the background application processes, giving interactive applications an edge over the others. (See Section 4.2.3.) Quota limits, processor affinity, and base priority are among the process attributes and data structures that can be inherited from one process to another. Process inheritance is described in Section 4.3.2.1.

A process's exception and debugging ports are interprocess communication channels to which the operating system sends messages when one of the process's threads generates an exception or when the process is being debugged. A thread in another process waits at the port to receive the message and take suitable action. For example, an environment subsystem thread can "listen" at the exception port to capture errors generated by its client processes, and a debugger can capture exceptions such as debugger breakpoints. (See Chapter 5, "Windows and the Protected Subsystems," for more information about port objects and environment subsystems.)

Of the process object services, most are self-explanatory. The create process service is flexible, allowing different subsystems to create processes with different initial attributes. The current process service lets a process quickly acquire a handle to itself without passing through the object manager. The terminate process service stops a process's threads, closes any open object handles, and deletes the process's virtual address space.

The virtual memory services shown in Figure 4-2 are actually implemented by the VM manager, but each of them requires a process handle as a parameter, designating a process whose virtual memory will be accessed. The virtual memory operations are described in Chapter 6, “The Virtual Memory Manager.”

## 4.2 What Are Threads?

If you are familiar with the subject of threads, you have likely encountered various definitions for a thread, including “a unit of execution,” “an independent program counter,” or “a schedulable entity within a process.” Although each of these definitions is essentially correct, none of them is satisfying. What exactly does it mean to be “a unit of execution”? Just what is the thing that executes on a processor?

While a process logically represents a job the operating system must do, a thread represents one of possibly many subtasks needed to accomplish the job. For example, suppose a user starts a database application in a window. The operating system represents this invocation of the database as a single process. Now suppose the user requests that a payroll report be generated from the database and sent to a file—conceivably a lengthy operation. While this operation is in progress, the user can enter another database query. The operating system represents each request—the payroll report and the new database query—as separate threads within the database process. The threads can be scheduled for execution independently on the processor, which allows both operations to proceed at the same time (concurrently). Operating systems provide threads in order to achieve this concurrency in a convenient and efficient way. More on that topic later.

The following are the essential components of a thread in the NT executive:

A unique identifier, called a client ID
The contents of a set of volatile registers representing the state of the processor
- Two stacks, one for the thread to use while executing in user mode and the other for it to use while executing in kernel mode

A private storage area for use by subsystems, runtime libraries, and dynamic-link libraries (DLLs)

The volatile registers, the stacks, and the private storage area are called the thread's context. The actual data composing a thread's context varies from one processor to another.

A thread resides within a process's virtual address space, using the address space for storage during the thread's execution. If more than one thread exists in the same process, they share the address space and all the process's resources, including its access token, its base priority, and the object handles in its object table. The NT kernel schedules threads for execution on a processor. Therefore, every NT process must have at least one thread before it can execute.

## 4.2.1 Multitasking and Multiprocessing

A processor is capable of executing only one thread at a time. However, a multitasking operating system allows users to run multiple programs, and it appears to execute all of them at the same time. It achieves this in the following way:

1. It runs a thread until the thread's execution is interrupted or until the thread must wait for a resource to become available.
2. It saves the thread's context.
3. It loads another thread's context.
4. It repeats this sequence as long as there are threads waiting to execute.

Switching the processor's execution from one thread to another in this manner is called context switching. In Windows NT, context switching is performed by the kernel component of the executive.

As illustrated with two threads in Figure 4-4 on the next page, a multitasking operating system continually alternates its execution from one thread to another. Each thread eventually finishes its subtask and then is either terminated or given another task. The extraordinary speed of the processor provides the illusion that all the threads execute at the same time.

Multitasking increases the amount of work the system accomplishes because most threads cannot execute continuously. Periodically, a thread stops executing and waits while a slow I/O device completes a data transfer or while another thread is using a resource it needs, for example. When one thread must wait, multitasking allows another thread to execute, taking advantage of processor cycles that otherwise would be wasted.

![](images/page_117_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  Thread1["Thread 1"] --> Processor["Processor"]
  Processor --> Thread2["Thread 2"]
  Thread2 --> Thread1
  Thread1 --> Thread2
  Thread2 --> Thread1
  Thread1 --> Thread2
  Thread2 --> Thread1
  Thread1 --> Thread2
  Thread2 --> Thread1
  Thread1 --> Thread2
  Thread2 --> Thread1
  Thread1 --> Thread2
  Thread2 --> Thread1
  Thread1 --> Thread2
  Thread2 --> Thread1
```
</details>

Figure 4-4. Multitasking

Preemptive multitasking is a form of multitasking in which the operating system does not wait for a thread to voluntarily yield the processor to other threads. Instead, the operating system interrupts a thread after the thread has run for a preset amount of time, called a time quantum, or when a higher-priority thread (such as one responding to user input) becomes ready to run. Preemption prevents one thread from monopolizing the processor and allows other threads their fair share of execution time. The NT executive is a preemptive multitasking system, as is its primary Windows environment, the Win32 subsystem. In the MS-DOS-based, nonpreemptive versions of Windows, a thread had to voluntarily relinquish control of the processor in order for multitasking to occur. Ill-mannered or primitive applications could hoard the processor to the detriment of other applications or of the system as a whole.

Sometimes two threads require the ability to communicate with one another to coordinate their activities toward achieving a common goal. For example, a C compiler might have one thread that preprocesses a C program and another thread that takes the first thread's output and compiles it into object code. The two threads must have a way to pass data between them.

Until the latter half of the 1980s, most operating systems allowed a process to have only one thread of execution.$^{1}$ (In fact, most operating systems used the term process to refer to an executable entity. Thread is a relatively new term.) Because every process had a separate address space, two processes had to establish either a region of shared memory or a shared file if they wanted to communicate with one another. Pipes were (and are) commonly used to accomplish this sort of interprocess communication. See Figure 4-5.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. Dave Cutler, chief architect of Windows NT, notes that VAX ELN, a real-time operating system he and others on the Windows NT team designed for Digital Equipment Corporation, had threads as early as 1983.</span></small>

![](images/page_118_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["C Source Code"] --> B("Preprocessor Process")
  B --> C["Buffer for Preprocessed Source\nShared Memory Pipe"]
  C --> D["Compiler Process"]
  D --> E["Object Code"]
```
</details>

Figure 4-5. Two-Process Compiler

Using two processes (each with one thread) to preprocess and compile a program would likely be faster than using a single process because a multitasking operating system can interleave the execution of the preprocessor thread and the compiler thread. As soon as the preprocessor places something in the shared buffer, the compiler can begin its work. Applications such as this that execute in two or more locations are called concurrent applications.

Concurrency in an application is useful on a single-processor computer but becomes even more useful on a multiprocessor computer. With multiple processors, the preprocessor and the compiler, using this example, can execute concurrently. If a concurrent application is well designed and minimizes its threads' contention for resources, it can execute faster on a multiprocessor computer than on a single-processor computer. Figure 4-6, when compared to Figure 4-4, illustrates this point.

![](images/page_118_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Processor_1["Processor 1"]
  A1["Thread 1"] --> B1["Through"]
  A2["Through"] --> B2["Through"]
    B1 -.-> C1["Done"]
    B2 -.-> C2["Done"]
    C1 -.-> D1["Time saved"]
  end

  subgraph Processor_2["Processor 2"]
  E1["Thread 2"] --> F1["Through"]
  E2["Through"] --> F2["Through"]
    F1 -.-> G1["Time saved"]
    F2 -.-> G2["Time saved"]
    G1 -.-> H1["Time saved"]
  end

  subgraph Execution["Execution"]
    I1["I/O or idle"] -.-> J1["Execution"]
  end
```
</details>

Figure 4-6. Multiprocessing

A multiprocessing operating system is one that is specially designed to run on computers with more than one processor. A symmetric multiprocessing (SMP) operating system, such as Windows NT, can run both operating system code and user code on any available processor. When there are more threads to run than processors to run them on, an SMP operating system also performs multitasking, dividing each processor's time among all waiting threads. (See Chapter 7, "The Kernel," for more information about thread scheduling on Windows NT.)

## 4.2.2 Multithreading

Using two processes to achieve concurrency is not always efficient. On some UNIX systems, for example, when one process creates (or forks) another, the system must copy everything in the first process's address space to the address space of the new process. For a large address space, this operation is time-consuming. Furthermore, the two processes must establish a way to share data, a job that is fast and easy on some operating systems but not on others. Windows NT addresses these problems by providing convenient mechanisms for sharing memory: by using copy-on-modify memory to avoid copying an entire address space from one process to another and by implementing a locally optimized message-passing facility. (The first two capabilities are described in Chapter 6, “The Virtual Memory Manager,” and the third—the local procedure call (LPC) facility—is described in Chapter 5, “Windows and the Protected Subsystems.”)

Even with such enhancements, there are times when a different approach to concurrency is beneficial—namely, multithreaded processes. As stated previously, the term thread refers to the movement of a processor through a program's instructions; each thread represents a separate program counter. A multithreaded process has two or more threads (and program counters) within a single process, sharing the same address space, object handles, and other resources.

Every NT process is created with a single thread. A program can create additional threads in the process as it needs to. These additional threads are often used for asynchronous operations in a program—that is, operations that can happen at any time without regard to the main flow of the program. I/O operations often fit into this category. For example, one might use a thread to periodically save a document being edited or to monitor a device, such as a keyboard or a mouse, for user input. By using one thread to run the main program and creating another thread to monitor a device, the system can schedule both operations separately on a processor, and multitasking occurs. When running on a multiprocessor computer, the two threads can execute simultaneously without the overhead of creating a second process and initializing its address space.

To achieve concurrency using threads, a program creates two or more threads to execute different parts of its program within the same process. A multithreaded compiler is depicted in Figure 4-7.

![](images/page_120_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["C Source Code"] --> B["Preprocessor Thread"]
  B -->|"Preprocessed source"| C["Compiler Thread"]
  C --> D["Object Code"]
```
</details>

Figure 4-7. Multithreaded Compiler

Multithreaded processes achieve concurrency without the disadvantages of using two processes. Threads require less overhead and are faster to create than are processes. (They are sometimes called “lightweight processes” for this reason.) Also, because all threads in a process share the same memory except for their stacks and register contents, no special data-passing mechanisms are required. One thread simply writes its output to memory, and another thread reads it as input. Similarly, all the process’s resources (objects) are equally available to all the threads in the process.

The NT kernel uses a priority-based scheme to select the order in which threads execute. Higher-priority threads execute before lower-priority threads, and the kernel changes a thread's priority periodically to ensure that all threads will execute. An application can allow its threads to execute on any processor in a multiprocessor computer, or it can limit their execution to a subset of the processors.

Creating a multithreaded process is an ideal solution for server applications (such as Windows NT's protected subsystems) that accept requests from clients and execute the same code for each request. For example, a file server performs operations on files; it opens files, reads from them, writes to them, and closes them. Although each request might require the server to operate on a different file, the server's program is loaded into memory only once. Each incoming request is received and handled by a separate server thread, which executes the appropriate server function. All the clients' requests are serviced concurrently. Figure 4-8 on the next page illustrates this point.

In this figure, two client processes (each with a single thread, represented as a squiggly line) use the message-passing facility to send a message to the server process. Multiple server threads are available to execute server code and reply to the clients.

![](images/page_121_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Client Process"] --> B["Message-Passing Facility"]
  C["Server Process"] --> B
  D["User Mode"] --> E["Kernel Mode"]
  B --> F["Server Threads"]
  B --> G["Client Process"]
```
</details>

Figure 4-8. Multithreaded Server

Note that writing multithreaded applications requires great care because all the threads within a process have complete access to the process's address space. Threads can accidentally get in each other's way, reading or writing memory out of turn.

Such is not the case for applications that use two processes to achieve concurrency and that communicate explicitly through messages or pipes. One process cannot accidentally or deliberately destroy or corrupt another process's address space. This is the reason why Windows NT protected subsystems are implemented as separate server processes (and why they are called "protected" subsystems). Each subsystem maintains control over its private address space, without interference from other subsystems or from user processes. Within a server, however, it is advantageous for multiple threads to run, sharing the same address space and resources.

Achieving concurrency by using multiple processes and by using multiple threads within a process are both useful techniques. The goals of the application determine which structure is more beneficial in any particular program.

In review, the following terms refer to an operating system's implementation of processes:

- Multitasking. Dividing the processor's time among threads waiting for execution and creating the illusion that all threads are executing simultaneously.
- Multiprocessing. Running the same operating system code on both single-processor and multiprocessor computers. A symmetric multiprocessing operating system runs system code and user code on all available processors.

\- Multithreading. Supporting more than one thread within a single process.

An advanced operating system should supply all of these capabilities. And Windows NT does.

## 4.2.3 Thread Object

An NT process remains inanimate until it has a thread that can be scheduled for execution. Once a process has a thread, that thread can create additional threads.

Like processes, NT executive threads are implemented as objects, created and deleted by the object manager. The process manager defines the body of thread objects and the system services used to manipulate threads once they are created. The thread object is depicted in Figure 4-9.

![](images/page_122_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Object Type"] --> B["Thread"]
  A --> C["Client ID\nThread context\nDynamic priority\nBase priority\nThread processor affinity\nThread execution time\nAlert status\nSuspension count\nImpersonation token\nTermination port\nThread exit status"]
  D["Object Body Attributes"] --> E["Create thread\nOpen thread\nQuery thread information\nSet thread information\nCurrent thread\nTerminate thread\nGet context\nSet context\nSuspend\nResume\nAlert thread\nTest thread alert\nRegister termination port"]
  E --> F["Services"]
```
</details>

Figure 4-9. Thread Object

Table 4-2 describes the thread object's attributes.

| Attribute | Purpose |
| --- | --- |
| Client ID | A unique value that identifies a thread when it calls a server |
| Thread context | The set of register values and other volatile data that defines the execution state of a thread |
| Dynamic priority | The thread's execution priority at any given moment |
| Base priority | The lower limit of the thread's dynamic priority |
| Thread processor affinity | The set of processors on which the thread can run, a (nonproper) subset of the processor affinity of the thread's process |
| Thread execution time | The cumulative amount of time a thread has executed in user mode and in kernel mode |
| Alert status | A flag that indicates whether the thread should execute an asynchronous procedure call (APC) |
| Suspension count | The number of times the thread's execution has been suspended without being resumed |
| Impersonation token | A temporary access token allowing a thread to perform operations on behalf of another process (used by subsystems) |
| Termination port | An interprocess communication channel to which the process manager sends a message when the thread terminates (used by subsystems) |
| Thread exit status | The reason for a thread's termination |

Table 4-2. Thread Object Attributes

As you can see, some of the attributes in the thread object resemble those in the process object. Certain attributes, such as the thread's processor affinity and dynamic priority, actually restrict or qualify the values applied to the process as a whole. For example, each thread has a processor affinity that is a nonproper subset of (equal to or less than) the processor affinity assigned to its process. Therefore, different threads within a process can be forced to run on different subsets of processors.

Similarly, each thread has a base execution priority that ranges from two levels below the process's base priority to two levels above it, as shown in Figure 4-10.

As shown in the figure, each thread also has a dynamic priority that begins at the thread's base priority and varies upward depending on the type of work the thread is doing. For example, if a thread is responding to user input, the NT kernel raises its dynamic priority; if it is compute bound, the kernel gradually lowers its dynamic priority to its base priority. By lowering one thread's base priority and raising another thread's base priority, subsystems can control the relative priorities of threads within a process. The process's base priority controls how far apart the priorities of threads within the process can range and how the threads' priorities relate to those of other processes.

![](images/page_124_chart_1.webp)

<details>
<summary>bar</summary>

| Role | Priority Level |
| --- | --- |
| Process | Base priority |
| Thread | Base priority |
| NT Executive | Dynamic priority |
</details>

Figure 4-10. Priority Relationships²

Like thread priorities, other attributes in the thread object exist to allow the operating system (and particularly the environment subsystems) to control the threads it creates. For example, the thread context attribute contains everything the operating system needs to know to continue a thread's execution after it has been interrupted—namely, the values stored in the processor's registers and on the thread's user-mode and kernel-mode stacks. By suspending a thread, altering its user-mode context, and then restarting the thread, an environment subsystem can modify the thread's behavior or start it executing at a location different from where it was suspended. (User-mode debuggers can also use this capability to control the execution of threads.)

Alerting a thread, another service provided for thread objects, is a capability that allows an environment subsystem or other parts of the operating system to asynchronously notify some thread that it must execute a special procedure. A thread that expects to be alerted can call a service to test whether an alert is pending. (See Section 4.2.5.)

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. This figure illustrates only the variable-priority threads, which run at priorities 0 through 15. Real-time threads run at priorities 16 through 31. See Chapter 7, "The Kernel," for more information.</span></small>

A thread's termination port is similar to a process's exception and debugging ports. The termination port allows an environment subsystem to be notified when a thread in one of its client processes terminates. It can then update any information it maintains about the thread or the process in which the thread resides.

The current thread service allows a thread to quickly acquire a handle to itself without explicitly opening one. It can use the handle, for instance, to retrieve information about itself, such as its total execution time, its current execution priority, and its processor affinity.

Subsequent sections provide more information about both process and thread services. The next chapter describes the Windows NT protected subsystems.

## 4.2.4 Synchronization

When a concurrent application runs, its threads often require a way to communicate with one another to coordinate their activities. Passing data through pipes is one example of communication. However, the simplest form of communication is called synchronization. Synchronization refers to the ability of one thread to voluntarily stop executing and wait until another thread performs some operation.

In the compiler examples presented earlier, the preprocessor reads C source code and writes its output into a memory buffer that it shares with the compiler. The compiler reads this output as its input, compiles it, and generates object code. When the program starts, the compiler thread must wait until the preprocessor thread has put something into the buffer before it tries to read from the buffer. Likewise, if the buffer becomes full, the preprocessor must wait until the compiler removes data from the buffer before placing more data into it.

All multitasking or multiprocessing operating systems must provide a way for threads to wait for another thread to do something—for example, to release a tape drive or to finish writing to a shared memory buffer. The operating system must also allow a thread to signal other threads that it has finished such an operation. Once notified, a waiting thread can continue its execution.

In the NT executive, these wait and signal capabilities are implemented as part of the object architecture. Synchronization objects are executive objects with which a thread can synchronize its execution. The synchronization objects include the following:

■ Process objects
■ Thread objects
- File objects
■ Event objects
■ Event pair objects
■ Semaphore objects
■ Timer objects
■ Mutant objects

The first three objects listed serve other purposes in addition to synchronization, but the last five objects exist solely to support synchronization. Together, these executive objects allow threads to coordinate their activities with a variety of system occurrences, applying different rules for different situations.

At any given moment, a synchronization object is in one of two states, either the signaled state or the nonsignaled state. The signaled state is defined differently for different objects. A thread object is in the nonsignaled state during its lifetime and is set to the signaled state by the NT kernel when the thread terminates. Similarly, the kernel sets a process object to the signaled state when the process's last thread terminates. In contrast, the timer object, like a stopwatch, is set to “go off” at a certain time. When its time expires, the kernel sets the timer object to the signaled state.

To synchronize with an object, a thread calls one of the wait system services supplied by the object manager, passing a handle to the object it wants to synchronize with. The thread can wait on one or several objects and can also specify that its wait should be canceled if it is not ended within a certain amount of time. Whenever the kernel sets an object to the signaled state, it checks to see whether any threads are waiting on the object. If so, the kernel releases one or more of the threads from their waiting state so that they can continue executing.

When choosing a synchronization mechanism, a program must take into account the rules governing the behavior of different synchronization objects. Whether a thread's wait ends when an object is set to the signaled state varies with the type of object the thread is waiting on, as Table 4-3 on the next page illustrates.

| Object Type | Set to Signaled State When | Effect on Waiting Threads |
| --- | --- | --- |
| Process | Last thread terminates | All released |
| Thread | Thread terminates | All released |
| File | 1/O operation completes | All released |
| Event | Thread sets the event | All released |
| Event pair | Dedicated client or server thread sets the event | Other dedicated thread released |
| Semaphore | Semaphore count drops to zero | All released |
| Timer | Set time arrives or time interval expires | All released |
| Mutant | Thread releases the mutant | One thread released |

Table 4-3. Definitions of the Signaled State

When an object is set to the signaled state, waiting threads are generally released from their wait states immediately. For example, an event object is used to announce the occurrence of some event. When the event object is set to the signaled state, all threads waiting on the event are released. The exception is any thread that is waiting on more than one object at a time; such a thread might be required to continue waiting until additional objects reach the signaled state.

In contrast to an event object, a mutant object (made visible as a mutex object to Win32 programmers) has ownership associated with it. It is used to gain mutually exclusive access to a resource, and only one thread at a time can hold the mutant. When the mutant object becomes free, the kernel sets it to the signaled state and then selects one waiting thread to execute. The thread selected by the kernel acquires the mutant object, and all other threads continue waiting. (Chapter 7, “The Kernel,” describes synchronization in greater detail.)

The NT executive's synchronization semantics are visible to Win32 programmers through the WaitForSingleObject() and WaitForMultipleObjects() API routines, which the Win32 subsystem implements by calling analogous system services supplied by the NT object manager. A thread in a Win32 application can synchronize with a Win32 process, thread, event, semaphore, mutex, or file object. For example, a thread might synchronize with another thread in a spreadsheet program. Assume that the application has a main thread that performs ordinary spreadsheet functions and a secondary thread that spools spreadsheet files to the printer. Now suppose the user prints a spreadsheet and, before spooling is complete, enters a command to exit the program. The main thread, which accepts the exit request, doesn't terminate the process immediately (although it might clear the screen). Instead, it calls the WaitForSingleObject() routine to wait for the spooler thread to finish spooling and terminate. After the spooler thread terminates, the main thread is released from its wait operation and terminates itself, which ends the spreadsheet program and terminates the spreadsheet process.

## 4.2.5 Alerts and Asynchronous Procedure Calls

In some situations, it is useful to allow one thread to asynchronously notify another thread to stop what it is doing. This operation, called an alert in the NT executive, is closely related to synchronization. Suppose a database application is responding to a query operation. It might not know whether the data it needs is available on a local computer or on a remote computer. To hedge its bets, it starts two threads; one searches for the data locally, and the other looks for the data on the network. As soon as one thread finds the data, it alerts the other thread. In response, the alerted thread stops what it was doing and returns, ready to work on a new task.

The alert capability is not used extensively in Windows NT except in combination with another asynchronous notification mechanism, called an asynchronous procedure call (APC). From time to time, the operating system needs to notify a thread that the thread must perform some action. Sometimes the thread must do the work after an event occurs. For example, a user can tell Windows to send a message reminding him of a scheduled meeting time. In Windows NT, this type of asynchronous notification is accomplished by employing a user-mode APC—that is, the Win32 subsystem calls the NT executive to set a timer and provides a pointer to a procedure (an APC) that will send a message to the user. When the timer goes off, the NT executive prompts a Win32 subsystem thread to execute the APC procedure. Afterward, the Win32 thread proceeds with what it was doing.

Although some asynchronous operations are generated by user-mode programs, most are generated by the operating system, and particularly by the NT I/O system. The NT I/O system is asynchronous, which means that a caller can start an I/O operation and then do other work while a device completes the operation. When the device finishes transferring data, the I/O system must interrupt whatever the calling thread is doing and copy the results of the I/O operation to the thread's address space. The I/O system uses a kernel-mode APC to perform this action.

User-mode and kernel-mode APCs vary in several respects, but one difference is especially notable. A kernel-mode APC can interrupt a user-mode thread's execution at any time and force it to execute the procedure. Ordinarily this happens unbeknownst to an application. A software interrupt occurs and, as with a hardware interrupt, the system simply “steals” the application's thread for a short time and causes it to execute the APC procedure. A user-mode APC, in contrast, can be delivered only at control points when the thread that requested it is prepared to execute it.

NT provides two ways in which a thread can control when it receives a user-mode asynchronous notification (an alert or a user-mode APC). The thread can either call a native service to test whether it has been alerted, or it can wait on an object handle, specifying that its wait can be interrupted by an alert. In either case, if a user-mode APC is pending for the thread, the NT kernel delivers it, and the thread executes the procedure. The kernel then resumes the thread's execution from the point at which it was interrupted.

The Win32 API makes alerts and APCs visible through its extended (NT-only) I/O routines. The ReadFileEx() and WriteFileEx() API routines allow a thread to read from or write to a file asynchronously, supplying an APC routine that the thread will execute after the I/O operation is complete. The WaitForSingleObjectEx() and WaitForMultipleObjectsEx() routines let the thread wait in an alertable state at some point after issuing the I/O call. The POSIX subsystem doesn't provide APC capabilities to POSIX applications, but it uses kernel-mode APCs to emulate the delivery of POSIX signals to POSIX processes. Similarly, future environment subsystems can use APCs to implement other asynchronous notification facilities. The topic of APCs reappears in later discussions of the NT kernel, which controls APC processing, and the NT I/O system, which uses APCs extensively.

## 4.3 Process Structure

Processes are dynamic entities, created and destroyed as the operating system runs. One process creates another, which in turn can create others. The term process structure refers to how an operating system creates, manages, and discards processes and threads and how one process relates to others while it exists.

Programmers who write Win32, MS-DOS, OS/2, or POSIX applications never see NT's native processes and threads. The Win32 subsystem and other subsystems shield programmers from them, creating customized environments in which a Win32 programmer sees only Win32-like processes, a POSIX programmer sees only POSIX-like processes, and so on. However, it is largely the underlying capabilities of the NT executive's process structure that allow these disparate environments to coexist in the same operating system.

The next section discusses some of the requirements of various environment subsystems, and the subsequent section describes the mechanisms that the NT process manager provides for the subsystems.

## 4.3.1 Environment Subsystem Requirements

One of the main tasks of a Windows NT environment subsystem is to emulate the API that the subsystem's client applications expect (the Win32 or POSIX APIs, for example). Another major function is to implement the process structures required by those clients. Mark Lucovsky and Steve Wood, who designed Windows NT's original POSIX and OS/2 environment subsystems, carefully considered the capabilities these and future subsystems would require in order to emulate their respective APIs. They identified the following process-related capabilities required of a typical environment:

- Creating and terminating processes and threads
■ Recording and maintaining relationships between processes
- Performing operations (both local and network) on behalf of a client process
- Reading to, writing from, and otherwise manipulating a client process's address space
- Stopping a client's thread, possibly altering its user-mode context, and restarting it
- Capturing and handling exceptions generated by client processes

Process creation, the first item in the list, is a common operation for a subsystem and one that illustrates how environment subsystems accomplish their work using native process services. Figure 4-11, shown on the following page, depicts the relationship between creating a process from an application program and creating an NT executive process.

A client application—Win32, POSIX, or OS/2 in this example—creates a process using the API appropriate for its environment. The process creation call is transmitted via the NT executive's message-passing facility (described in Chapter 5, "Windows and the Protected Subsystems") to the appropriate server, which calls the NT process manager to create a native process.

![](images/page_131_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["POSIX Application"] -->|fork| B["POSIX Subsystem"]
  C["Win32 Application"] -->|CreateProcess| D["Win32 Subsystem"]
  E["OS 2 Application"] -->|DosExecPgm| F["OS 2 Subsystem"]
  
  subgraph Client_Processes ["Client Processes"]
    A
    C
    E
  end
  
  B -->|"Create NT process"| G["System Services"]
  D -->|"Create NT process"| G
  F -->|"Create NT process"| G
  
  subgraph Kernel_Mode ["Kernel Mode"]
    H["Object Manager"]
    I["Security Reference Monitor"]
    J["Process Manager"]
    K["Local Procedure Call Facility"]
    L["Virtual Memory Manager"]
    M["Kernel"]
  end
  
  G --> H
  G --> I
  G --> J
  G --> K
  G --> L
  G --> M
  
  subgraph System_Services ["System Services"]
    N["Create process object"]
    O["Object Manager"]
    P["Security Reference Monitor"]
    Q["Process Manager"]
    R["Local Procedure Call Facility"]
    S["Virtual Memory Manager"]
    T["I/O Manager"]
    U["File Systems"]
    V["Cache Manager"]
    W["Device Drivers"]
    X["Network Drivers"]
  end
  
  H -.-> N
  I -.-> N
  J -.-> N
  K -.-> N
  L -.-> N
  M -.-> N
```
</details>

Figure 4-11. Creating a Process

After creating a native process, the NT process manager returns a handle to a process object. The environment subsystem takes the handle and constructs the appropriate return value expected by the original client application. What each subsystem returns is shown in Figure 4-12.

Note that an environment subsystem must do some additional work after it receives a process handle from the process manager and before it returns a result to the client application. For example, the subsystem calls the process manager again to create a thread for the new process.

As you can see in Figure 4-12, different operating system environments return different results when a process is created. Similarly, operating systems vary in the rules and conventions they adopt for managing processes. One of the fundamental differences among the operating system environments available on Windows NT is their ability to support multithreaded processes. Win32 and OS 2, for example, allow multiple threads per process, whereas POSIN, MS-DOS, and the Windows 16-bit environment do not.

![](images/page_132_image_1.webp)

<details>
<summary>flowchart</summary>

This diagram illustrates the data flow and return paths for different subsystems (POSIX, Win32, OS/2) across User Mode and Kernel Mode.
</details>

Figure 4-12. Returning from Process Creation

Another example of the differences among operating system environments is the way in which each subsystem's processes relate to one another. POSIX and OS/2, for example, organize their client processes into hierarchies, or process trees. They each create an initial process that creates the so-called child processes. The child processes, in turn, create their own child processes. Except for the initial process, every process has a parent from which it inherits certain resources and characteristics. Figure 4-13, shown on the next page, illustrates these relationships.

Both POSIX and OS/2 use the relationships between their client processes to manage them. For example, when a POSIX process or an OS/2 process terminates, the operating system tracks down and terminates all of its descendant processes. Moreover, a POSIX-compliant operating system maintains other types of relationships between processes, including process groups (collections of related processes) and sessions (collections of process groups). POSIX systems implement detailed process-control semantics related to process groups and sessions that have no precise counterparts in other operating systems. The NT executive must allow each of its environment subsystems to support whatever process relationships it requires.

![](images/page_133_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Initial Process"] -->|parent| B["Process 2"]
  A -->|child| B
  A -->|parent| C["Process 3"]
  B -->|parent| C
  B -->|child| D["Process 4"]
  C -->|parent| E["Process 5"]
  C -->|child| F["Process 6"]
  D -->|parent| E
  E -->|parent| C
  C -->|child| F
```
</details>

Figure 4-13. POSIX or OS/2 Process Hierarchy

In addition to differences in process groupings and in the use of single-threaded processes or multithreaded processes, environment subsystems differ in the rules they use for creating new processes. Table 4-4 details some of the differences among the process structures of three operating system environments Windows NT supports.

|  | Windows(32-bit) | POSIX | OS/2 |
| --- | --- | --- | --- |
| API routine | CreateProcess() | fork() | DosExecPgm() |
| Process hierarchy | Maintains no formal parent/child relationships | Creates new process as child of caller | Creates new process as child of caller |
| Inheritance | Copies to child process all object handles that were opened with the inheritance attribute | Copies parent's file descriptors to child process | Copies to child process all of parent's file, pipe, and semaphore handles that were opened with inheritance rights |

Table 4-4. Process Creation Semantics

(continued)

Table 4-4. continued

|  | Windows(32-bit) | POSIX | OS/2 |
| --- | --- | --- | --- |
| Address space initialization | Initializes process's address space with an executable program | Initializes child's address space by copying parent's address space | Initializes child's address space with an executable program |
| Process identification | Returns a handle to the new process | Returns process ID for new child | Returns process ID for new child (if child runs asynchronously) |
| Threads | Creates one thread and supports multithreading | Creates one thread but does not support multithreading | Creates one thread and supports multithreading |

As you can see, process hierarchies, address space initialization, and process identification vary in different environments. Although some of the differences seem minor, the process manager must support all environments equally well and must allow their different process structures to coexist without conflicting. The following section explains how this is done.

## 4.3.2 Native Process Structure

While designing the native NT process structure, the developers quickly realized that even if it were possible, providing multiple types of process structures in the base operating system would result in a highly complex and chaotic system. Fortunately, most details pertaining to process structure are not fundamental to the operation of the underlying operating system. Process structures could be implemented in the user-mode environment subsystems outside the NT executive. To accomplish this, the NT executive's process structure does not enforce any set of rules that might preclude another. Instead, it supplies a basic set of mechanisms that the subsystems can use as a foundation for implementing their own process structures. As an example of this approach, Table 4-5, shown on the next page, details the NT executive's flexible process creation rules.

The NT executive views process creation as the creation of an object—nothing more. When the process manager finishes creating a new process, it returns the new process's handle to the environment subsystem. The subsystem is responsible for calling the process manager to create a thread in the process.

NT

| API routine | NtCreateProcess() |
| --- | --- |
| Process hierarchy | Creates new process as independent peer of caller and returns an object handle |
| Inheritance | Caller specifies a parent from which the new process inherits object handles that were opened with the inheritance attribute |
| Address space initialization | Initializes new process's address space with an executable program or as a copy of the parent's address space |
| Process identification | Returns NT object handle for new process |
| Threads | Does not create a thread in the new process automatically, but supports multithreading |

Table 4-5. Native NT Process Creation Semantics

The NT process manager does not record which process created which. Therefore, in order to emulate the unique process relationships required by their applications, each environment subsystem maintains records of client processes it has created and the relationships that exist among them. The following sections describe some of the facilities the NT executive provides the subsystems for managing their clients.

## 4.3.2.1 Managing Client Processes

A native NT process must be given a minimal set of resources, in addition to a thread, before it can do any work. If you refer back to Figure 4-2 on page 86, you'll see that a process has an access token, address space contents, and handles to objects. These resources, plus process-specific quotas and other settings, are in whole or in part inherited from another process, a “parent process.”

The term “parent process” is enclosed in quotation marks because of the NT executive’s unique notion of an assignable parent. Consider the illustration shown in Figure 4-14.

In this figure, a POSIX application calls the POSIX subsystem to create a new POSIX process. The subsystem, also a process, calls the NT executive to create a native process. Because the POSIX subsystem is acting on behalf of the client application, the new process should inherit its resources from the client, not from the subsystem. The same holds true for Win32 and OS/2 applications that create new processes. To allow the environment subsystems to emulate the process inheritance semantics their applications require, the NT executive's create process service lets a caller (the subsystem in this case) optionally specify the new process's parent.

![](images/page_136_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["POSIX Application"] -->|"fork"| B["POSIX Subsystem"]
  B -->|"Create NT process"| C["Kernel Mode"]
  D["Parent process for inheritance"] -.-> B
```
</details>

Figure 4-14. Assigning a Parent Process

The new native NT process inherits the parent's access token, quota limits, base priority, and default processor affinity. It also inherits any handles in the parent's object table that were opened with an inheritance designation. The parent's address space can also be inherited if the subsystem requests it. The POSIX subsystem uses this feature to emulate the POSIX fork() API routine, whereas the Win32 and OS/2 subsystems specify an executable image to load into the new process's address space.

Before it can execute, a new process must be given a thread. To a Win32 or an OS/2 application, creating a thread is not considered a separate operation from creating a new process. Win32 and OS/2 applications expect the thread to be there already when the process creation routine returns. The thread is not automatically created in NT, however, so the subsystems must call the process manager again to create a thread in the new process. When creating a thread, the process manager allows subsystems to specify a process to which the new thread belongs. This lets the Win32 subsystem, for example, create a process for one of its clients and then place a thread in that client's address space. The new thread begins executing at the client process's base priority, on the set of processors listed in the client's processor affinity, and under the constraints of the client's access token.

In addition to creating processes and threads on behalf of other processes, the NT process manager provides facilities that allow a subsystem to attach to a client's address space and read and write to it, to allocate and free a client's virtual memory, and to suspend a client's threads, alter the threads' execution states, and restart them. The subsystem can also duplicate object handles from its own object table into the client's object table. Furthermore, it can terminate a client's threads or a client process.

These powerful capabilities give user-mode subsystems control that in most operating systems is limited to kernel-mode operating system code. They allow the environment subsystems freedom to control their client applications and to establish an operating system environment for them that differs from the NT executive's native environment.

## 4.3.2.2 Preventing Misuse

Creating processes and threads on behalf of another process, reading and writing another process's virtual memory, and controlling another process's threads are operations that should not be used indiscriminately. To prevent misuse, the Windows NT security system (specifically its object protection mechanisms) ensures that such operations are carefully controlled.

At their most basic level, the Windows NT environment subsystems are simply ordinary processes. Like other processes, they determine what access rights are granted to the processes they create. Because virtually all user-mode processes are created by environment subsystems, the subsystems control the actions of all user processes in the system.

For example, when creating a client process, a subsystem denies the client the ability to bypass the subsystem and terminate itself by calling a native NT service. Were this not the case, the process could leave the subsystem's global data structures in an inconsistent state, possibly disrupting other processes that are under the control of that environment. The subsystem prevents this by not giving the new process delete access to its own process object in the object's access control list (ACL). (See Chapter 3, "The Object Manager and Object Security.") Without delete access, the process can never open an object handle that lets it terminate itself, and the security system will not allow the terminate service to succeed unless it is given a valid handle.

Because of the way object security works, unless a subsystem explicitly gives a client process a capability, the client cannot acquire it. Thus, a subsystem designer doesn't need to think of all the devious things a user process could do and prevent them. Instead, it is enough to decide only what the process should be able to do and to grant the client those capabilities. For the most part, this means that no ordinary user-mode process can successfully call native NT services. A user-mode process can call only the API routines provided by the subsystem that created it.

These same mechanisms also prevent user-mode processes from terminating or manipulating other processes. A process can call only those API routines available in its environment (Win32 or POSIX, for example) to manipulate another process. Furthermore, a process's ability to call even those services is constrained by its access rights to the native objects it would be affecting. Once again, by not giving a client process access rights to native objects, an environment subsystem can prevent the client from misbehaving. The Windows NT security architecture, working tirelessly in the background, guarantees it.

## 4.4 In Conclusion

Processes are a fundamental division of labor and resources within Windows NT. They allow the operating system to divide its work into functional units to achieve efficient use of the processor. Windows NT divides processes into executable units called threads. Threads allows a single process to concurrently execute different parts of its program and achieve better processor utilization, especially on multiprocessor computers. A process consists of an address space and a set of resources that all of its threads share as they execute.

The NT executive's process structure is primitive and flexible, allowing environment subsystems to construct whatever semantics they require in order to support their clients. They are free to establish process hierarchies, to implement process inheritance, and to initialize the address spaces of their clients as they see fit. They can also control client processes in other ways, by performing actions on behalf of their clients and by reading and writing their clients' virtual memory. All of these capabilities are monitored by the security system, which checks the access rights a process has on the objects it is trying to manipulate before allowing such operations.

The next chapter focuses in more detail on the structure of the Windows NT subsystems and on the LPC message-passing facility, which allows client and subsystem processes to communicate with one another.