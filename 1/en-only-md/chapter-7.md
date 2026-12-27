# CHAPTER SEVEN

# THE KERNEL

The developers of the NT executive sometimes describe its kernel component as “the bottom of the food chain.” The metaphor, although imperfect, is correct in at least one regard: An operating system, like any large body of software, consists of layer upon layer of code. Higher layers of code rely on more primitive (but in this case, more powerful) functions and data structures provided by lower layers. Another metaphor, perhaps more apt, likens the kernel to the hub of a wheel. It is the center of the operating system around which everything else revolves.

The kernel performs the most fundamental operations in Windows NT, determining how the operating system uses the processor or processors and ensuring that they are used prudently. Thus, the success of the entire operating system rides on the kernel's correct and efficient operation.

With this challenge, it was essential that the NT kernel rest in capable hands. Dave Cutler, director of the Windows NT development group and primary architect of the system, designed and implemented the NT kernel. Dave, a former senior corporate consultant at Digital Equipment Corporation (DEC), was instrumental in designing several successful DEC operating systems, among them the VAX/VMS operating system and the RSX-IIM operating system for the PDP-II machine.

Dave's overriding goal for the NT kernel was to provide a low-level base of well-defined, predictable operating system primitives and mechanisms that would allow higher-level components of the NT executive to do what they need to do. Using kernel primitives, the NT executive can build higher-level abstractions of an infinite variety. It doesn't need to resort to backdoor interfaces, undocumented side effects, or direct hardware manipulation. The kernel separates itself from the rest of the executive by implementing operating system mechanisms and avoiding policy-making. It leaves nearly all policy decisions to the NT executive. $^{1}$

By providing a rich set of controlled, uniform mechanisms, the NT kernel enables Windows NT to grow and change over time, but in a predictable, orderly way. Richard Rashid, in discussing why he and his colleagues created the Mach operating system (a client/server version of UNIX) stated that “...the UNIX kernel has become a ‘dumping ground’ for virtually every new feature or facility....Abstractions have become mixed and information has been jumbled.” $^{2}$  This is a common fate of popular operating systems during their multi-decade lifetimes. They are pushed to their architectural limits, extended, and then pushed again. The NT kernel, by relying on simple, extensible primitives and by rejecting policies that might become outdated, seeks to shield the NT executive from an eventual “dumping ground” fate.

## 7.1 Overview

Separating the operating system's mechanisms from its policies is an important principle in Windows NT. Mechanisms refer to the way in which tasks are performed in a system, as exemplified by algorithms and code. Policies determine which tasks should be performed and when, or even whether certain tasks should be performed at all. Operating system code that maintains a strict line between mechanisms and policies helps the operating system remain flexible. Policies can be changed over time without causing a ripple of changes throughout the system or forcing the mechanisms to change too.

The principle of separating policies from mechanisms exists at several levels in Windows NT. At the highest level, each environment subsystem establishes a layer of operating system policies that differs from that of the other subsystems. Beneath the subsystems, the NT executive establishes another, more basic layer of policies that accommodates all the subsystems. At the lowest layer of the operating system, the kernel avoids policy-making altogether. Instead, it serves as a layer between the rest of the operating system and the processor. Forcing all processor-related operations to be channeled through the kernel results in greater portability and predictability. The executive exerts only limited control over these operations by calling kernel functions.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. The kernel is a component of the executive, but its nature is different. For convenience, this chapter frequently uses the term executive to refer to all kernel-mode components of the operating system except the kernel.</span></small>

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. Richard Rashid, "Threads of a New System," UNIX Review, August 1986.</span></small>

In addition to the functions it provides to the NT executive, the kernel performs four main tasks:

■ Schedules threads for execution
■ Transfers control to handler routines when interrupts and exceptions occur
■ Performs low-level multiprocessor synchronization
- Implements system recovery procedures after a power failure occurs

The kernel is different from the rest of the executive in several ways. Unlike other parts of the executive, the kernel is never paged out of memory. Similarly, although it can be interrupted to execute an interrupt service routine (see Chapter 8, “The I/O System”), its execution is never preempted. In other words, multitasking ceases for short periods of time while the kernel runs. The kernel always runs in kernel mode, Windows NT’s privileged processor mode, and is designed to be small, compact, and as portable as performance and differences in processor architectures allow. The kernel code is written primarily in C, with assembly code reserved for those tasks that require the fastest possible code or that rely heavily on the capabilities of the processor.

Outside the kernel, the executive represents threads and other shareable resources as objects. These objects require some policy overhead, such as object handles to manipulate them, security checks to protect them, resource quotas to be deducted when they are created, and the prosaic mechanics of allocating and deallocating memory to hold them. This overhead is eliminated in the kernel, which implements a set of simpler objects, called kernel objects, that helps the kernel control central processing and supports the creation of executive objects. Most executive-level objects encapsulate one or more kernel objects, incorporating their powerful, kernel-defined attributes.

One set of kernel objects, called control objects, establishes semantics for controlling various operating system functions. This set includes the kernel process object, the asynchronous procedure call (APC) object, the deferred procedure call (DPC) object, and several objects used by the I/O system, including the interrupt object, the power notify object, and the power status object. Another set of kernel objects, known as dispatcher objects, incorporates synchronization capabilities and alters or affects thread scheduling. The dispatcher objects include the kernel thread, kernel mutex, kernel mutant, kernel event, kernel event pair, kernel semaphore, and kernel timer. The executive uses kernel functions to create instances of kernel objects, to manipulate them, and to construct the more complex objects it provides to user mode. The kernel objects are discussed in more detail throughout this and the following chapter.

Describing the kernel's design presents a chicken-and-egg problem. There is no particularly appropriate starting point because each part of the kernel relies on the other parts. Therefore, topics in this chapter proceed in order of general interest or significance to the operating system's functioning. Thread scheduling and dispatching are discussed first, followed by interrupt and exception handling. Multiprocessor synchronization is described next, followed by power failure recovery, a topic closely related to Chapter 8's topic—the I/O system.

## 7.2 Thread Scheduling and Dispatching

A thread is an executable entity that runs in the address space of a process, using resources allocated to the process. One of the NT kernel's jobs is to keep track of the threads that are ready to execute and to select the order in which they will run, a task known as thread scheduling. When conditions are right, the kernel selects a new thread to run and performs a context switch to it. A context switch is the procedure of saving the volatile machine state associated with a running thread, loading another thread's volatile state, and starting the new thread's execution. The module that performs these duties is the kernel's dispatcher.$^{3}$

This section begins with some background information about how the kernel represents threads and processes, followed by a discussion about the dispatcher's duties: scheduling and context switching.

## 7.2.1 Kernel Process and Thread Objects

The dispatcher's job is to ensure that of all the threads waiting to execute, the processors are always executing the most appropriate ones. When system events that change the status of some thread occur, the dispatcher examines the list of waiting threads and performs a context switch to a new thread if a change is required.

Although the dispatcher manipulates threads, it does not share the same view of threads as user-mode programs do or as the rest of the operating system does. The kernel works with a pared-down version of the thread object, called the kernel thread object. A kernel thread object is contained within an executive thread object and represents only the information the kernel needs in order to dispatch the thread for execution. Similarly, the kernel implements a minimal version of a process object, called a kernel process object. Figure 7-1 illustrates the relationship between kernel process and kernel thread objects and their higher-level, executive counterparts.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">3. The term dispatch means to transfer control. In this context, it refers to thread dispatching, or transferring control to a thread. It can also mean transferring control to an appropriate handler routine when an interrupt or exception occurs.</span></small>

As shown in Figure 7-2 on the next page, the kernel process object contains a pointer to a list of kernel threads. (The kernel has no knowledge of handles, so it bypasses the object table.) The kernel process object also points to the process's page table directory (used to keep track of the process's virtual address space), the total time the process's threads have executed, the process's default base scheduling priority, and the default set of processors on which the threads can run (called their processor affinity). The kernel maintains control over the information stored in the kernel process object. The rest of the executive can read or alter the information only by calling a kernel function.

![](images/page_232_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Access Token"] --> B["Kernel Process"]
  B --> C["Thread Objects"]
  C --> D["Kernel Thread"]
  D --> E["Process Object"]
  F["Handle 1"] --> G["Object Table"]
  H["Handle 2"] --> G
  G --> D
  G --> E
  E --> B
  B -.-> D
  B -.-> E
```
</details>

Figure 7-1. Kernel Process Object and Kernel Thread Objects

![](images/page_233_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph ProcessObject["Process Object"]
  KPO["Kernel Process Object"] -->|Page Table Directory| KPO
  KPO -->|Default Processor Affinity| KPO
  KPO -->|Total Execution Time| KPO
  KPO -->|Default Base Scheduling Priority| KPO
  end

  subgraph ThreadObjects["Thread Objects"]
  KPO --> KPOThread["Kernel Thread Object"]
  KPOThread --> KPOThread2["Kernel Thread Object"]
  end
```
</details>

Figure 7-2. Kernel Process Object

The kernel thread object is more complicated than the kernel process object. It contains some obvious information, such as a thread's processor affinity (a nonproper subset of the process's default setting) and the total amount of time the thread has executed. It also includes the thread's base scheduling priority (which can differ from the default base scheduling priority assigned to its process) and the thread's current priority. A particularly important bit of data that the kernel thread object contains is the dispatcher state of a thread. A thread can be in any of six states at any given time, only one of which makes the thread eligible for execution. The dispatcher states of a thread are illustrated in Figure 7-3 on page 210.

A thread's “life cycle” starts when a program creates a new thread. The request filters down to the NT executive, where the process manager allocates space for a thread object and calls the kernel to initialize the kernel thread object contained within it. Once initialized, the thread progresses through the following states:

- Ready. When looking for a thread to execute, the dispatcher considers only the pool of threads in the ready state. These threads are simply waiting to execute.
- Standby. A thread in the standby state has been selected to run next on a particular processor. When the correct conditions exist, the dispatcher performs a context switch to this thread. Only one thread can be in the standby state for each processor on the system.

Running. Once the dispatcher performs a context switch to a thread, the thread enters the running state and executes. The thread's execution continues until either the kernel preempts it to run a higher priority thread, its time quantum ends, it terminates, or it voluntarily enters the waiting state.
- Waiting. A thread can enter the waiting state in several ways: A thread can voluntarily wait on an object to synchronize its execution; the operating system (the I/O system, for example) can wait on the thread's behalf; or an environment subsystem can direct the thread to suspend itself. When the thread's wait ends, the thread moves back to the ready state to be rescheduled.
Transition. A thread enters the transition state if it is ready for execution but the resources it needs are not available. For example, the thread's kernel stack might be paged out of memory. Once its resources are available, the thread enters the ready state.
- Terminated. When a thread finishes executing, it enters the terminated state. Once terminated, a thread object might or might not be deleted. (The object manager sets policy regarding when to delete the object.) If the executive has a pointer to the thread object, it can reinitialize the thread object and use it again.

The waiting state bears a little more discussion. A thread is in the waiting state when it is waiting for an object or a group of objects to be set to the signaled state. As discussed in Chapter 4, “Processes and Threads,” executive objects that support synchronization are always in one of two states: either signaled or nonsignaled. Objects remain in the nonsignaled state until some significant event takes place. A thread, for example, is set to the signaled state when it terminates. Any user threads that waited on the terminated thread’s handle are released and can continue executing. Similarly, a file object is set to the signaled state when a requested I/O operation completes. A thread waiting on the file handle is released from its wait state and can continue executing.

It is, in fact, the kernel that implements Windows NT's wait and signal semantics (not to be confused with POSIX signals, which are more closely akin to NT exceptions). Every synchronization object visible to user mode incorporates one or more of the kernel's dispatcher objects. For example, a thread object contains a kernel thread, an event object contains a kernel event, and a file object contains a kernel event. The kernel is responsible for setting dispatcher objects to the signaled state according to well-defined rules; when it does, it releases threads that were waiting on those objects by changing their dispatcher state from waiting to ready. This in turn prompts the dispatcher to initiate thread scheduling, the topic of the next section. This chapter later revisits the subject of kernel dispatcher objects and synchronization.

![](images/page_235_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  Start["Create and initialize thread object"] --> Init["Initialized"]
  Init -->|Place in ready queue| Ready["Ready"]
  Ready -->|Select for execution| Standby["Standby"]
  Standby -->|Preempt| Ready
  Ready -->|Resources become available| Transition["Transition"]
  Transition -->|Set object to signaled state| Ready
  Ready -->|Preempt| Running["Running"]
  Running -->|Execution completes| Terminated["Terminated"]
  Terminated -->|Reinitialize| Init
  Running -->|Thread waits on an object handle| Waiting["Waiting"]
  Waiting -->|Resources unavailable| Transition
  Running -->|Preempt or time quantum ends| Ready
  Start -->|Context-switch to it and start its execution dispatching| Running
```
</details>

Figure 7-3. Thread States

## 7.2.2 Scheduling Priorities

The kernel's dispatcher uses a priority scheme to determine the order in which threads should execute, scheduling higher-priority threads before those with lower priorities. The kernel even discontinues, or preempts, a thread's execution if a higher-priority thread becomes ready to execute.

Initially, a thread gets its priority from the process in which it is created. For example, when an environment subsystem creates a process, it assigns a default base priority to the process (a system default or a number set by a system administrator). The thread inherits that base priority and can alter it to be either slightly higher or slightly lower. This is the scheduling priority at which the thread begins executing. The thread's priority might then vary from that base as it executes.

In order to make thread-scheduling decisions, the kernel maintains a set of data structures known collectively as the dispatcher database. The dispatcher database keeps track of which threads are waiting to execute and which processors are executing which threads. The most important structure in the dispatcher database is called the dispatcher ready queue. This queue is really a series of queues, one queue for each scheduling priority. The queues, shown in Figure 7-4 on the next page, contain threads that are in the ready state, waiting to be scheduled for execution.

As the figure illustrates, the NT executive supports 32 priority levels, divided into two classes: real-time and variable-priority. Real-time threads, those with priorities 16 through 31, are high-priority threads used by time-critical programs—such as an instrument-monitoring application—that require immediate attention from the processor.

When the dispatcher reschedules a processor, it starts at the highest-priority queue and works its way down until it finds a thread; thus, it schedules all real-time threads before scheduling any variable-priority threads. Most threads in the system fall into the variable-priority class, with priorities ranging from 1 to 15. (Priority 0 is reserved for system use.) These threads are called variable priority because the dispatcher adjusts their priorities as they execute to optimize system response time. For instance, because Windows NT is a preemptive multitasking system, the dispatcher interrupts a thread after it has executed for a full time quantum. If the interrupted thread is a variable-priority thread, the dispatcher lowers the thread's priority. Thus, the priority of a compute-bound thread gradually decays (down to its base priority).

In contrast, the dispatcher raises a thread's priority after releasing it from a wait operation. Executive code outside the kernel usually determines the size of a thread's priority boost, but the boost size follows a pattern based on what the thread was waiting for. For example, a thread waiting for keyboard input receives a larger boost than one that was waiting for disk I/O to complete. Overall, interactive threads tend to run at a high variable priority, I/O-bound threads at an intermediate priority, and compute-bound threads at a low priority. (A variable-priority thread cannot have its priority boosted into the real-time class.)

A thread's processor affinity also plays a role in deciding the order in which threads execute. The kernel selects a thread based on its priority, and then it checks which processors the thread can run on. If the thread's processor affinity does not allow it to run on any available processor, then the kernel selects the next-higher-priority thread.

![](images/page_237_chart_1.webp)

<details>
<summary>other</summary>

| Scheduling Priority | Thread | Status |
| --- | --- | --- |
| 31 | J | — |
| 19 | I | — |
| 16 | H | — |
| 15 | G | — |
| 5 | E | — |
| 4 | B | — |
| 0 | A | — |
</details>

![](images/page_237_image_2.webp)

<details>
<summary>text_image</summary>

CPU 0	CPU 1	CPU 2 ... 
Idle Threads
</details>

Figure 7-4. Dispatcher Ready Queue

When nothing is happening in the system, the kernel supplies one thread (per processor) that can always execute. These threads are called idle threads, and the dispatcher treats them as if their priority were below that of all other threads. An idle thread simply loops, checking whether another thread has entered the standby state and is ready to execute on its processor. When it detects a thread, the idle thread initiates a context switch to that thread. The idle thread also checks whether there are any deferred procedure call (DPC) routines to be executed. (DPCs are described in Section 7.3.2.3.)

## 7.2.3 Context Switching

After a thread executes for a complete time quantum, the kernel preempts it and reschedules the processor. Time quantum expiration is not the only thing that initiates thread scheduling, however. Scheduling is event driven, triggered when the thread that is running can't continue or when the status of a thread changes and the executing thread is no longer the highest-priority thread. Some examples of conditions that cause rescheduling are listed below:

- When a thread becomes ready to execute—for instance, a newly initialized thread or one just released from the waiting state
When a thread's time quantum ends, when it terminates, or when it enters the waiting state
When the dispatcher or the executive (perhaps at the request of an application program) changes a thread's priority
When the executive or an application program changes the processor affinity of a thread that is running

The purpose of rescheduling is to select the thread to execute next on a particular processor and put it into the standby state. Simply finding the thread is not enough, however. The dispatcher must also start its execution.

If the thread that was running has terminated or otherwise cannot continue executing, the dispatcher simply performs a context switch to the new thread. Otherwise, the dispatcher needs to do more. For example, if a high-priority, real-time thread becomes ready to execute but a lower priority thread is still running, the dispatcher must preempt the executing thread. To preempt a thread, the dispatcher requests a software interrupt to initiate a context switch, as shown in Figure 7-5 on the next page.

When rescheduling threads, the kernel uses the dispatcher database to quickly determine which processors are busy, which are idle (running their idle thread), and what priority of thread each processor is executing. In this example, the kernel (running on Processor A) determines that Processor B is running a thread with a lower priority than that of the newly ready thread. The kernel requests a dispatch interrupt to preempt the thread running on Processor B. The kernel running on Processor B responds to the interrupt by rescheduling, that is, initiating a context switch from the priority 3 thread it is running to the new thread. The preempted thread is reset to the ready state and returned to the dispatcher ready queue to be scheduled later, perhaps on a different processor. Although most threads are placed at the end of the queue for their priority, a preempted thread is given the benefit of being placed in the first position of the queue.

![](images/page_239_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Processor A"] -->|Priority 5| B["Processor B"]
  B -->|Priority 3| C["Processor B"]
  C --> D["The executing thread sets an event, causing a waiting thread to become ready at priority 4. Reschedule."]
  D --> E{"Will you wait?"}
  E --> F["Can another processor run this newly ready thread?"]
  F --> G["Yes. Put the thread in the standby state for Processor B and request a dispatch interrupt on Processor B."]
  G --> H["Resume."]
  H --> I["Preempt the running thread, and set it to the ready state. Execute a context switch to the standby thread."]
  I --> J["INTERRUPT"]
  J --> K["(Priority 4)"]
```
</details>

Figure 7-5. Thread Dispatching on a Multiprocessor System

A thread's context and the procedure for context switching varies depending on the architecture of a processor. A typical context switch requires saving and reloading the following data:

Program counter
■ Processor status register

■ Other register contents
■ User and kernel stack pointers
- A pointer to the address space in which the thread runs (the process's page table directory)

To make a context switch, the kernel saves this information by pushing it onto the current thread's kernel-mode stack and updating the stack pointer. The kernel loads the new thread's context and, if the new thread is in a different process, loads the address of its page table directory so that its address space is available. After the kernel does some cleanup, control passes to the new thread's restored program counter and the thread begins executing.

It is worth repeating here that although a thread running NT executive code can be preempted by a higher-priority thread, a thread running kernel code cannot be preempted. When the kernel runs, it effectively runs at a priority higher than that of any other thread in the system. (Actually, it temporarily disables thread dispatching.) Although it can't be preempted, most of the kernel can be interrupted by high-level interrupts, a topic described later in this chapter.

## 7.3 Interrupt and Exception Handling

Interrupts and exceptions are operating system conditions that divert the processor to code outside the normal flow of control. They can be detected by either hardware or software. When an interrupt or an exception is detected, the processor stops what it is doing and transfers control (dispatches) to a special location in memory, the address of the code that deals with the condition. In NT, this code is called the trap handler.

The NT kernel distinguishes between interrupts and exceptions in the following way. An interrupt is an asynchronous event, one that can occur at any time, unrelated to what the processor is executing. Interrupts are generated primarily by I/O devices, processor clocks, or timers, and they can be enabled (turned on) or disabled (turned off).

An exception, in contrast, is a synchronous condition, resulting from the execution of a particular instruction. Exceptions can be reproduced by running the same program with the same data under the same conditions. Examples of exceptions include memory access violations, certain debugger instructions, and divide-by-zero errors. The NT kernel also regards system service calls as exceptions (although technically, they are system traps).

The following discussion focuses on interrupt and exception handling as it is implemented on the MIPS R4000 processor. Implementations of Windows NT on other architectures might work differently because of variations in the support supplied by the processor.

## 7.3.1 Trap Handler

The term trap refers to a processor's mechanism for capturing an executing thread when an exception or interrupt occurs, switching from user mode into kernel mode, and transferring control to a fixed location in the operating system. In Windows NT, the processor transfers control to the NT kernel's trap handler, a module that acts as a switchboard by fielding exceptions and interrupts detected by the processor and transferring control to code that handles the condition.

Exceptions and interrupts can be generated by either hardware or software. For example, a bus error exception is caused by a hardware problem, whereas a divide-by-zero exception is caused by a software bug. Likewise, an I/O device can generate an interrupt, or the kernel itself can issue a software interrupt. Figure 7-6 illustrates some of the conditions that activate the trap handler and the modules the trap handler calls to service them.

![](images/page_241_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Trap Handler"] --> B["Interrupt Dispatcher"]
  A --> C["System Service Dispatcher"]
  D["Interrupt Service Routines"] --> E["System Services"]
  F["System Service Call"] --> G["Hardware Exceptions / Software Exceptions"]
  H["Virtual Address Exceptions"] --> I["(Exception frame)"]
  J["Virtual Address Exceptions"] --> K["VM Manager's Pager"]
  L["System Service Dispatcher"] --> M["Exception Dispatcher"]
  N["Exception Handlers"] --> O["Exception Handlers"]
```
</details>

Figure 7-6. Interrupt and Exception Dispatching

When invoked, the trap handler disables interrupts briefly while it records the machine state (information that would be wiped out if another interrupt or exception occurred). It creates a trap frame in which it stores the execution state of the interrupted thread. This information allows the kernel to resume execution of the thread after handling the interrupt or the exception. The trap frame is usually a subset of a thread's complete context. As mentioned in the previous section, a thread's context varies with the architecture of the processor.

The trap handler resolves some problems itself, such as some virtual address exceptions, but in most cases, it determines the condition that occurred and transfers control to other kernel or executive modules. For example, if the condition was a device interrupt, the kernel transfers control to the interrupt service routine (ISR) provided by the device driver for the interrupting device. If the condition was caused by a call to a system service, the trap handler transfers control to the system service code in the NT executive. The remaining exceptions are fielded by the kernel's own exception dispatcher. The following sections describe interrupt dispatching, system-service dispatching, and exception handling in greater detail.

## 7.3.2 Interrupt Dispatching

Hardware-generated interrupts typically originate from I/O devices that must notify the processor when they need service. Interrupt-driven devices allow the operating system to get the maximum use of the processor by overlapping central processing with I/O operations. The processor starts an I/O transfer to or from a device and then executes other threads while the device completes the transfer. When the device is finished, it interrupts the processor for service. Pointing devices, printers, keyboards, disk drives, and network cards are generally interrupt driven.

System software can also generate interrupts. For example, the kernel can issue a software interrupt to initiate thread dispatching and to asynchronously break into the execution of a thread. The kernel can disable interrupts so that the processor does not receive them, but it does so only infrequently—at critical moments while processing an interrupt or dispatching an exception, for example.

A submodule of the kernel's trap handler, called the interrupt dispatcher, responds to interrupts. It determines the source of an interrupt and transfers control either to an external routine that handles the interrupt, called an interrupt service routine (ISR), or to an internal kernel routine that responds to the interrupt. Device drivers supply ISRs to service device interrupts, and the kernel provides interrupt handling routines for other types of interrupts.

The following subsection begins by describing the types of interrupts that the NT kernel supports. More details about interrupt processing follow, including a brief discussion about the way device drivers interact with the kernel. The last subsection describes the software interrupts that the kernel recognizes and the kernel objects that are used to implement them.

## 7.3.2.1 Interrupt Types and Priorities

Different processors are capable of recognizing different numbers and types of interrupts. The interrupt dispatcher maps hardware-interrupt levels onto a standard set of interrupt request levels (IRQLs) recognized by the operating system.

IRQLs rank interrupts by priority. IRQL priorities are different from the scheduling priorities described earlier. A scheduling priority is an attribute of a thread, whereas an IRQL is an attribute of an interrupt source, such as a keyboard or a mouse. In addition, each processor has an IRQL setting that changes as operating system code executes. A thread running in kernel mode can raise or lower the IRQL setting of the processor on which it is running to mask or unmask lower-level interrupts.

The kernel defines a set of portable IRQLs, which it can augment if a processor has special interrupt-related features (a second clock, for example). Interrupts are serviced in priority order, and a higher-priority interrupt preempts the servicing of a lower-priority interrupt. The portable IRQLs are shown in Table 7-I, from highest to lowest priority.

The IRQLs from high level down to device level I are reserved for hardware interrupts, and dispatch/DPC level and APC level interrupts are software interrupts that the kernel generates. The low IRQL is not really an interrupt level at all; it is the setting at which normal thread execution takes place and all interrupts are allowed to occur.

Each processor's IRQL setting determines which interrupts that processor can receive. As a kernel-mode thread runs, it raises or lowers the processor's IRQL. As Figure 7-7 illustrates, interrupts from a source with an IRQL above the current setting interrupt the processor, whereas interrupts from sources with IRQLs equal to or below the current level are blocked, or masked, until an executing thread lowers the IRQL.

A kernel-mode thread raises and lowers the IRQL of the processor on which it is running, depending on what it is trying to do. For example, when an interrupt occurs, the trap handler (or perhaps the processor) raises the processor's IRQL to the assigned IRQL of the interrupt source. This blocks all

| IRQL | Type of Interrupt |
| --- | --- |
| High level | Machine check or bus error4 |
| Power level | Power failure |
| Interprocessor interrupt level | Work request from another processor |
| Clock level | Interval clock |
| Device level n | Highest-priority I/O device |
| ⋮ | ⋮ |
| Device level I | Lowest-priority I/O device |
| Dispatch/DPC level | Thread dispatching and deferred procedure call (DPC) processing |
| APC level | Asynchronous procedure call (APC) processing |
| Low level | Normal thread execution |

Table 7-1. Interrupt Request Levels (IRQLs)

![](images/page_244_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Processor_A["Processor A"]
    direction TB
  I1["IRQL = Clock"] --> I2["Interrupts Masked on Processor A"]
  end

  subgraph Processor_B["Processor B"]
    direction TB
  I3["IRQL = Dispatch/DPC"] --> I4["Interrupts Masked on Processor B"]
  end

  subgraph IRQL_Setting["IRQL Setting"]
    direction TB
  H1["High"] --> H2["Power"]
  H2 --> H3["Interprocessor Notification"]
  H3 --> H4["Clock"]
  H4 --> H5["Device n"]
  H5 --> H6["..."]
  H6 --> H7["..."]
  H7 --> H8["Device 1"]
  H8 --> H9["Dispatch/DPC"]
  H9 --> H10["APC"]
  H10 --> H11["Low"]
  end
```
</details>

Figure 7-7. Masking Interrupts

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">4. These catastrophic hardware errors actually generate exceptions rather than interrupts. However, when a machine check or bus occurs, the kernel raises the processor's IRQL to high level to mask all interrupts so that it can shut down the system immediately, preventing damage.</span></small>

interrupts at and below that IRQL (on that processor only), which ensures that the processor servicing the interrupt is not waylaid by a less-important interrupt. The masked interrupts are either handled by another processor or held back until the IRQL drops. Changing a processor's IRQL is a powerful operation that must be performed with great care. User-mode threads cannot change the processor's IRQL.

Each interrupt level has a specific purpose. The processor issues a power level interrupt when it detects a drop in voltage from the power source. A power level interrupt causes the operating system to shut itself down, recording critical information about the system's state before it does so that it can restart when the power returns and continue where it left off. (See Section 7.5 for more information.) The kernel issues an interprocessor interrupt (IPI) to request that another processor perform an action, such as dispatching a particular thread for execution or updating its translation lookaside buffer (TLB) cache. The system clock generates an interrupt at regular intervals, and the kernel responds by updating the clock and measuring thread execution time. If a processor supports two clocks, the kernel adds another clock interrupt level for performance measurement. The kernel provides a number of interrupt levels for use by interrupt-driven devices; the exact number varies with the processor and system configuration. The kernel uses software interrupts at dispatch/DPC and APC IRQLs to initiate thread scheduling and to asynchronously break into a thread's execution. Software interrupts are described in Section 7.3.2.3.

## 7.3.2.2 Interrupt Processing

When an interrupt occurs, the trap handler saves the machine's state and then calls the interrupt dispatcher. The interrupt dispatcher immediately raises the processor's IRQL to the level of the interrupt source to mask interrupts at and below that level while interrupt servicing is in progress.

Like many operating systems, NT uses an interrupt dispatch table (IDT) to locate the routine to handle a particular interrupt. The IRQL of the interrupting source serves as a table index, and table entries point to the interrupt-handling routines, as shown in Figure 7-8.

After the service routine executes, the interrupt dispatcher lowers the processor's IRQL to where it was before the interrupt occurred and then loads the saved machine state. The interrupted thread resumes executing where it left off. When the kernel lowers the IRQL, lower-priority interrupts that were blocked might materialize. If this happens, the kernel repeats the process to handle the new interrupt.

![](images/page_246_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Interrupt Dispatch Table (IDT)"] --> B["High"]
  A --> C["Power"]
  A --> D["IPI"]
  A --> E["Clock"]
  A --> F["Device n"]
  A --> G["..."]
  A --> H["Device 1"]
  A --> I["Dispatch/DPC"]
  A --> J["APC"]
  A --> K["Low"]
  
  B --> L["System Shutdown Routine"]
  C --> M["System Power-Down Routine"]
  D --> N["Interprocessor Interrupt Handler"]
  E --> O["Clock Handler"]
  F --> P["Device n ISR"]
  G --> Q["..."]
  H --> R["Device 1 ISR"]
  I --> S["Thread Dispatcher/DPC Handler"]
  J --> T["APC Handler"]
  K --> U["(none)"]
```
</details>

Figure 7-8. Servicing an Interrupt

Each processor has a separate interrupt dispatch table so that different processors can run different ISRs, if appropriate. For example, in a multiprocessor system, each processor receives the clock interrupt but only one processor updates the system clock in response to this interrupt. However, all the processors use the interrupt to measure time quantum and to initiate rescheduling when a thread's time quantum ends. Similarly, some system configurations might require that certain device interrupts be handled by a particular processor.

Most of the routines that handle interrupts reside in the kernel. The kernel updates the clock time, for example, and shuts down the system when a power level interrupt occurs. However, many interrupts are generated by external devices, such as keyboards, pointing devices, and disk drives. Therefore, device drivers need a way to tell the kernel which routine to call when a device interrupt occurs.

The kernel provides a portable mechanism—a kernel control object called an interrupt object—that allows device drivers to register ISRs for their devices. An interrupt object contains all the information the kernel needs to associate a device ISR with a particular level of interrupt, including the address of the ISR, the IRQL at which the device interrupts, and the entry in the kernel's IDT with which the ISR should be associated.

Associating an ISR with a particular level of interrupt is called connecting an interrupt object, and dissociating an ISR from an IDT entry is called disconnecting an interrupt object. These operations, accomplished by calling a kernel function, allow a device driver to “turn on” an ISR when the driver is loaded into the system and to “turn it off” again if the driver is unloaded.

Using the interrupt object to register an ISR prevents device drivers from fiddling directly with interrupt hardware, which differs among processor architectures, and from needing to know any details about the interrupt dispatch table. This kernel feature aids in creating portable device drivers because it eliminates the need to code in assembly language or to reflect processor differences in device drivers.

Interrupt objects provide other benefits as well. By using the interrupt object, the kernel can synchronize the execution of the ISR with other parts of a device driver that might share data with the ISR. (See Chapter 8, “The I/O System,” for more information.) Furthermore, interrupt objects allow the kernel to easily call more than one ISR for any interrupt level. If multiple device drivers create interrupt objects and connect them to the same IDT entry, the interrupt dispatcher calls each routine when an interrupt occurs at that level. This allows the kernel to easily support “daisy-chain” configurations, in which several devices interrupt at the same priority.

## 7.3.2.3 Software Interrupts

Although hardware generates most interrupts, the NT kernel also generates software interrupts for a variety of tasks:

■ Initiating thread dispatching
- Handling timer expiration
- Asynchronously executing a procedure in the context of a particular thread
■ Supporting asynchronous I/O operations

Descriptions of these tasks follow.

Dispatch Interrupts You've already seen one place in which the kernel uses software interrupts—in the thread dispatcher. When a thread can no longer continue executing, perhaps because it has terminated or because it waits on an object handle, the kernel calls the dispatcher directly to effect an immediate context switch. However, sometimes the kernel detects that rescheduling should occur when it is deep within many layers of code. In this situation, the ideal solution is to request dispatching but defer its occurrence until the kernel completes its current activity. Using a software interrupt is a convenient way to achieve this.

For synchronization purposes (see Section 7.4), the kernel always raises the processor's IRQL to dispatch/DPC level or above when it runs, which masks software interrupts (and disables thread dispatching). When the kernel detects that dispatching should occur, it requests a dispatch/DPC level interrupt, but because the IRQL is at or above that level, the processor holds the interrupt in check. When the kernel completes its current activity, it lowers the IRQL below dispatch/DPC level, and the dispatch interrupt surfaces.

Deferred Procedure Call (DPC) Interrupts Activating the dispatcher by using a software interrupt is a way to defer dispatching until conditions are right. NT uses software interrupts to defer other types of processing as well.

Dispatching takes place at the dispatch/DPC IRQL. Interrupts that occur at this level pass through the trap handler to the dispatcher, which performs thread scheduling. En route, the kernel also processes deferred procedure calls (DPCs). A DPC is a function that performs a system task, one that is less important than the current task. The functions are called “deferred” because they might not execute immediately. Similar to dispatch interrupts, DPCs execute only after the kernel (or, often, the I/O system) finishes more important work and lowers the processor's IRQL below dispatch/DPC level.

DPCs provide the operating system with the capability to generate an interrupt and execute a system function in kernel mode. The kernel uses DPCs to process timer expiration (and release threads waiting on the timers) and to reschedule the processor after a thread's time quantum expires. Device drivers use DPCs to complete I/O requests. (See Chapter 8, "The I/O System," for more information.)

A DPC is represented by a DPC object, a kernel control object that is not visible to user-mode programs but is visible to device drivers and other system code. The most important piece of information the DPC object contains is the address of the system function that the kernel will call when it processes the DPC interrupt. DPC routines that are waiting to execute are stored in a kernel-managed queue called the DPC queue. To request a DPC, system code calls the kernel to initialize a DPC object and then places it in the DPC queue.

Placing a DPC in the DPC queue prompts the kernel to request a software interrupt at dispatch/DPC level. Because DPCs are generally queued by software running at a higher IRQL, the requested interrupt does not surface until the kernel lowers the IRQL to APC level or low level. DPC processing is depicted in Figure 7-9.

DPC routines execute “under the covers”; that is, when the IRQL drops, they execute without regard to what thread is running. Because user-mode threads execute at low IRQL, the chances are good that a DPC will interrupt the execution of an ordinary user’s thread. This means, for example, that a DPC might execute in your address space with access to your resources, without your knowing it. Because of this and because they execute at dispatch/DPC IRQL, DPCs cannot acquire system resources or modify the borrowed thread’s virtual memory. They can call kernel functions but cannot call system services, generate page faults, or create or wait on objects. Fortunately, only system code can queue a DPC, and the operating system guarantees that its DPCs behave correctly. (Device drivers must be sure to use them properly as well.)

![](images/page_249_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["DPC"] --> B("DPC Queue")
  B --> C("DPC")
  C --> D["Dispatch/DPC"]
  D --> E["Interrupt Dispatch Table"]
  E --> F["High Power Failure"]
  E --> G["..."]
  E --> H["..."]
  H --> I["Dispatcher"]
  I --> J{"DPC Queue"}
  J --> K["When the IRQL drops below dispatch/DPC level"]
  K --> L["DPC interrupt occurs."]
  L --> M["① A timer expires, and the kernel queues a DPC that will release any threads waiting on the timer. The kernel then requests a software interrupt."]
```
</details>

Figure 7-9. Delivering a DPC

DPCs are provided primarily for device drivers, but the kernel uses them too. The kernel most frequently uses a DPC to handle time-quantum expiration. At every tick of the system clock, an interrupt occurs at clock IRQL. The clock interrupt handler (running at clock IRQL) updates the system time and then decrements a counter that tracks how long the current thread has run. When the counter reaches zero, the thread's time quantum has expired and the kernel might need to reschedule the processor, a lower-priority task that should be done at dispatch/DPC IRQL. The clock interrupt handler queues a DPC to initiate thread dispatching and then finishes its work and lowers the processor's IRQL. Because the DPC interrupt has a lower priority than do device interrupts, any pending device interrupts that surface are handled before the DPC interrupt occurs.

Asynchronous Procedure Call (APC) Interrupts When the kernel queues a DPC object, the ensuing DPC interrupt breaks into the execution of whatever thread is running. Sometimes it is also handy to be able to interrupt a specific thread and direct it to execute a procedure.

The kernel provides the means to do that with what is called an asynchronous procedure call (APC). Both system code and user-mode code can queue an APC, although kernel-mode APCs are more powerful. Like the DPC, an APC executes asynchronously when conditions are right. For user-mode APCs, the conditions imposed are as follows:

The thread that is to execute the APC must be running.
The processor's IRQL must be at low level.
The thread that is the target of the user-mode APC must have declared itself to be alertable (a topic discussed shortly).

Kernel-mode APCs do not require “permission” from a target thread to run in that thread’s context, as user-mode APCs do. Kernel-mode APCs can interrupt a thread and execute a procedure without the thread’s intervention or consent.

A program queues an APC to a particular thread by calling the kernel, either directly (for system code) or indirectly (for user-mode code). The kernel, in turn, requests a software interrupt at APC level, and when all the conditions listed above are met, the targeted thread is interrupted, and it executes the APC.

Like DPCs, APCs are described by a kernel control object, called an APC object. APCs waiting to execute reside in a kernel-managed APC queue. Unlike the DPC queue, which is system-wide, the APC queue is thread-specific—each thread has its own APC queue. When asked to queue an APC, the kernel inserts it into the queue belonging to the thread that will execute the APC routine.

Because an APC executes in the context of a particular thread and because it executes at a lower IRQL, it does not operate under the same restrictions as a DPC. It can acquire resources (objects), wait on object handles, incur page faults, and call system services. This makes APCs useful even for user-mode code.

Although user-mode code cannot create or queue an APC object directly, certain native NT services accept a user-mode APC routine as a parameter. For example, a subsystem or DLL can specify an APC routine when it sets a timer. When the timer goes off, the kernel queues the APC back to the subsystem, which executes it. If a subsystem makes NT's APC capability available to client applications, an application could, for example, use APCs to perform garbage collection at regular intervals. Similarly, native I/O services take an optional APC as a parameter, which allows a caller to perform a routine based on the outcome of an I/O operation. (Although the Win32 subsystem doesn't export NT APCs directly in its API, it does provide APC capabilities in its ReadFileEx() and WriteFileEx() API routines.)

Although it can't block kernel-mode APCs, a thread can block delivery of user-mode APCs. In fact, a thread must explicitly indicate its willingness to accept a user-mode APC interrupt by declaring itself to be alertable. It can do this either by waiting on an object handle and specifying that its wait is alertable or by testing directly whether it has a pending APC. In both cases, if a user-mode APC is pending, the kernel interrupts (alerts) the thread, transfers control to the APC routine, and resumes the thread's execution when the APC routine completes.

The NT executive uses kernel-mode APCs to perform operating system work that must be completed within the address space (in the context) of a particular thread. It can use kernel-mode APCs to direct a thread to stop executing an interruptible system service, for example, or to record the results of an asynchronous I/O operation in a thread's address space. Environment subsystems use kernel-mode APCs to make a thread suspend or terminate itself or to get or set its user-mode execution context. Chapter 8, “The I/O System,” revisits the topic of APCs because they are used extensively in NT I/O processing.

## 7.3.3 Exception Dispatching

In contrast to interrupts, which can occur at any time, exceptions are conditions that result directly from the execution of the program that is running. Microsoft C defines a software architecture known as structured exception handling, which allows applications to respond to exceptions uniformly. Chapter 2, "System Overview," introduced the basic concepts behind structured exception handling. This subsection examines it from another point of view—how the kernel sees an exception and what it does when one occurs.

All exceptions, except those simple enough to be resolved by the trap handler, are serviced by a kernel module called the exception dispatcher. (Refer to Figure 7-6.) This kernel module is dependent on the processor architecture, but it is written in C. The exception dispatcher's job is to find an exception handler that can “dispose of” the exception. The following are architecture-independent exceptions that the kernel defines:

| Memory access violation | Integer divide by zero |
| --- | --- |
| Integer overflow | Floating-point overflow/underflow |
| Floating point divide by zero | Floating-point reserved operand |
| Debugger breakpoint | Data-type misalignment |
| Illegal instruction | Privileged instruction |
| Debugger single step | Guard page violation |
| Page read error | Paging file quota exceeded |

The NT kernel traps and handles some of these exceptions, unbeknownst to user programs. For example, encountering a debugger breakpoint while executing a program being debugged generates an exception, which the kernel handles by calling the debugger. The kernel handles certain other exceptions by returning an unsuccessful status code to the caller.

A few exceptions are allowed to filter back, untouched, to user mode. For example, a memory access violation or an arithmetic overflow generates an exception that the operating system does not handle. An environment subsystem or a native application can establish frame-based exception handlers to deal with these exceptions by using high-level language statements designed specifically for exception handling. Microsoft C is the first Microsoft language to support structured exception handling but Windows NT's exception handling capabilities are not language-specific.

The term frame-based refers to an exception handler's association with a particular procedure activation. When a procedure is invoked, a stack frame representing that activation of the procedure is pushed onto the stack. A stack frame can have one or more exception handlers associated with it, each of which protects a particular block of code in the source program. When an exception occurs, the kernel searches for an exception handler associated with the current stack frame. If none exists, the kernel searches for an exception handler associated with the previous stack frame, and so on, until it finds a frame-based exception handler. If no exception handler is found, the kernel calls its own default exception handlers. (Note that exception handling is implemented differently on different processors. The Intel x86 implementation uses a stack-frame approach, whereas the MIPS R4000 implementation uses a table-based approach.)

When an exception occurs, whether it is explicitly raised by software or implicitly raised by hardware, a chain of events begins in the kernel. Control transfers to the trap handler, which creates a trap frame (as it does when an interrupt occurs). The trap frame will allow the system to resume where it left off if the exception is resolved. The trap handler also creates an exception record that contains the reason for the exception and other pertinent information.

If the exception occurred in kernel mode, the exception dispatcher simply calls a routine to locate a frame-based exception handler that will handle the exception. Because unhandled kernel-mode exceptions are considered fatal operating system errors, you can assume that the dispatcher always finds an exception handler.

If the exception occurred in user mode, the exception dispatcher does something more elaborate. You might recall from Chapter 4, “Processes and Threads,” that an environment subsystem can establish a debugger port and an exception port for each process it creates. The kernel uses these in its default exception handling, as illustrated in Figure 7-10.

![](images/page_253_image_5.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["Exception"] --> B["Trap Handler"]
  B --> C["(Exception frame, client thread ID)"]
  C --> D["Exception Dispatcher"]
  D --> E["Exception Handlers"]
  E --> F["Debugger (first chance)"]
  E --> G["Frame-Based Handlers"]
  E --> H["Debugger (second chance)"]
  E --> I["Environment Subsystem"]
  E --> J["Kernel Default Handler"]
```
</details>

Figure 7-10. Dispatching an Exception

Debugger breakpoints are common sources of exceptions. Therefore, the first action the exception dispatcher takes is to send a message (via LPC) to the debugger port associated with the process that incurred the exception. This allows a user to manipulate data structures and issue debugger commands.

If no debugger port is registered or if the debugger doesn't handle the exception, the exception dispatcher switches into user mode and calls a routine to find a frame-based exception handler. If none is found or if none handles the exception, the exception dispatcher switches back into kernel mode and calls the debugger again to allow the user to do more debugging.

If the debugger isn't running and no frame-based handlers are found, the kernel sends a message to the exception port associated with the thread's process. This exception port, if one exists, was registered by the environment subsystem that controls this thread. The exception port gives the environment subsystem, which presumably is listening at the port, the opportunity to translate the NT exception into an environment-specific signal or exception. For example, when POSIX gets a message from the kernel that one of its threads generated an exception, the POSIX subsystem sends a POSIX-style signal to the thread that caused the exception.

Although by default the POSIX subsystem associates an exception port with each of its processes, other subsystems might not supply a port or might not take action when the kernel informs them of an unhandled exception in one of their processes. If the kernel progresses this far in processing the exception and the subsystem doesn't handle the exception, the kernel executes a default exception handler that simply terminates the process whose thread caused the exception.

## 7.3.4 System Service Dispatching

As Figure 7-6 illustrated, the NT kernel's trap handler dispatches interrupts, exceptions, and system service calls. The previous sections described interrupt and exception handling, and this section looks briefly at system services. System service calls, which generate traps that are treated as exceptions in Windows NT, are interesting from the viewpoint of system extensibility. The way in which the kernel implements system services allows new services to be added dynamically to the operating system in future releases.

Whenever a user-mode thread calls a system service, the thread is suddenly allowed to run privileged operating system code. Ordinarily, this is anathema to an operating system. A user-mode thread could tamper with system data structures or move things around in memory, wreaking havoc on the system or on other users. For this reason, processors generally provide a special instruction only for system services. The instruction—syscall on MIPS processors and int 2Eh on Intel x86 processors—is generated when a user-mode thread calls a system service. The hardware issues a trap and switches from user-mode to kernel-mode execution. When this happens, the kernel copies the caller's arguments from the thread's user-mode stack to its kernel-mode stack (so that the user can't change the arguments willy-nilly), and then executes the system service.

As Figure 7-II illustrates, the kernel uses a system-service dispatch table to find system services. This table is similar to the interrupt dispatch table described earlier except that each entry contains a pointer to a system service rather than to an interrupt handling routine.

![](images/page_255_image_3.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  A["System service call"] --> B["Trap Handler"]
  B --> C["System Service Dispatcher"]
  C --> D["System Service Dispatch Table"]
  D --> E["0"]
  D --> F["1"]
  D --> G["2"]
  D --> H["3"]
  D --> I["..."]
  D --> J["n"]
  J -.-> K["System Service Extensions"]
```
</details>

Figure 7-11. System Service Exceptions

Using a system-service dispatch table provides an opportunity to make native NT services extensible. The kernel can support new system services simply by expanding the table, without requiring changes to the system or to applications. After code is written for a new service, a system administrator could simply run a utility program that dynamically creates a new dispatch table. The new table would contain another entry that points to the new system service. Although neither this capability nor its user interface is present in the first release of Windows NT, it could be added at a later time.

## 7.4 Multiprocessor Synchronization

The concept of mutual exclusion is a crucial one in operating systems development. It refers to the guarantee that one, and only one, thread can access a particular resource at a time. Mutual exclusion is necessary when a resource does not lend itself to shared access or when sharing would result in an unpredictable outcome. For instance, if two threads copy a file to a printer port at the same time, their output could be interspersed. Similarly, if one thread reads a memory location while another one writes to it, the first thread will receive unpredictable data. In general, “writable” resources cannot be shared without restrictions, whereas resources that are not subject to modification can be shared. Figure 7-12 illustrates what happens when two threads running on different processors both write data to a circular queue.

![](images/page_256_image_4.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  A["Processor A"] -->|"Get queue tail\nInsert data at current location"| B["Processor B"]
  B -->|"Get queue tail"| C["Processor B"]
  C -->|"Insert data at current location /*ERROR*/Increment tail pointer"| D["Processor B"]
```
</details>

Figure 7-12. Incorrect Sharing of Memory

Because the second thread got the value of the queue tail pointer before the first thread had updated it, the second thread inserted its data into the same location that the first thread had used, overwriting data and leaving one queue location empty. Note that although this figure illustrates what could happen on a multiprocessor system, the same error could occur on a single-processor system if the operating system were to perform a context switch to the second thread before the first thread updated the queue tail pointer.

Sections of code that access a nonshareable resource are called critical sections. To ensure correct code, only one thread at a time can execute in a critical section. While one thread is writing to a file, updating a database, or modifying a shared variable, no other thread can be allowed to access the same resource. The code shown in Figure 7-12 is a critical section that incorrectly accesses a shared data structure without mutual exclusion.

The issue of mutual exclusion, although important for all operating systems, is especially important (and intricate) for a tightly-coupled, symmetric multiprocessing (SMP) operating system such as Windows NT, in which the same system code runs simultaneously on more than one processor, sharing certain data structures stored in global memory. In Windows NT, it is the kernel's job to provide mechanisms that system code can use to prevent two threads from modifying the same structure at the same time. The kernel provides mutual-exclusion primitives that it and the rest of the executive use to synchronize their access to global data structures.

The following subsection describes how the kernel uses mutual exclusion to protect its global data structures. The next section focuses on the mutual-exclusion and synchronization mechanisms the kernel provides to the executive and which it, in turn, provides to user mode.

## 7.4.1 Kernel Synchronization

At various stages during its execution, the kernel must guarantee that one, and only one, processor at a time is executing within a critical section. Kernel critical sections are the code segments that modify a global data structure such as the kernel's dispatcher database or its DPC queue. The operating system cannot function correctly unless the kernel can guarantee that threads access these data structures in a mutually exclusive manner.

The biggest area for concern is interrupts. For example, the kernel might be updating a global data structure when an interrupt occurs whose interrupt-handling routine also modifies the structure. Simple single-processor operating systems sometimes prevent such a scenario by disabling all interrupts each time they access global data, but the NT kernel has a more sophisticated solution. Before using a global resource, the kernel temporarily masks those interrupts whose interrupt handlers also use the resource. It does so by raising the processor's IRQL to the highest level used by any potential interrupt source that accesses the global data. For example, an interrupt at dispatch/DPC level causes the dispatcher, which uses the dispatcher database, to run. Therefore, any other part of the kernel that uses the dispatcher database raises the IRQL to dispatch/DPC level, masking dispatch/DPC level interrupts before using the dispatcher database.

This strategy is fine for a single-processor system, but it is inadequate for a multiprocessor configuration. Raising the IRQL on one processor does not prevent an interrupt from occurring on another processor. The kernel also needs to guarantee mutually exclusive access across several processors.

The mechanism the kernel uses to achieve multiprocessor mutual exclusion is called a spin lock. A spin lock is a locking mechanism associated with a global data structure, such as the DPC queue, shown in Figure 7-13.

Before entering either critical section shown in the figure, the kernel must acquire the spin lock associated with the protected DPC queue. If the spin lock is not free, the kernel keeps trying to acquire the lock until it succeeds. The spin lock is called a “spin lock” because the kernel (and thus, the processor) is held in limbo, “spinning,” until it gets the lock.

Spin locks, like the data structures they protect, reside in global memory. The code to acquire and release a spin lock is written in assembly language for speed and to exploit whatever locking mechanism the underlying processor architecture provides. On many architectures, spin locks are implemented with a hardware-supported test-and-set operation, which tests the value of a lock variable and acquires the lock in one atomic instruction. Testing and acquiring the lock in one instruction prevents a second thread from grabbing the lock between the time when the first thread tests the variable and the time when it acquires the lock.

![](images/page_258_image_6.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph TD
  ProcessorA["Processor A"] -->|Do\nTry to acquire\nDPC queue\nspin lock\nUntil SUCCESS| SpinLock["Spin Lock"]
  ProcessorB["Processor B"] -->|Do\nTry to acquire\nDPC queue\nspin lock\nUntil SUCCESS| DPCQueue["DPC Queue"]
  DPCQueue -->|Begin\nRemove DPC from queue End| DPCQueue
  DPCQueue -->|Begin\nAdd DPC to queue End| DPCQueue
  DPCQueue -->|Release DPC queue spin lock| DPCQueue
  DPCQueue -->|Release DPC queue spin lock| CriticalSection["Critical section"]
```
</details>

Figure 7-13. Using a Spin Lock

When a thread is trying to acquire a spin lock, all other activity ceases on that processor. Therefore, a thread that holds a spin lock is never preempted but is allowed to continue executing so that it will release the lock quickly. The kernel uses spin locks with great care, minimizing the number of instructions it executes while it holds a spin lock.

The kernel makes spin locks available to other parts of the executive through a set of kernel functions. Device drivers, for example, require spin locks in order to guarantee that device registers and other global data structures are accessed by only one part of a device driver (and from only one processor) at a time. This topic is revisited in Chapter 8, “The I/O System.”

## 7.4.2 Executive Synchronization

Executive software outside the kernel also needs to synchronize access to global data structures in a multiprocessor environment. For example, the VM manager has only one page frame database, which it accesses as a global data structure, and device drivers need to ensure that they can gain exclusive access to their devices. By calling kernel functions, the executive can create a spin lock, acquire it, and release it.

Spin locks only partially fill the executive's needs for synchronization mechanisms, however. Because waiting on a spin lock literally stalls a processor, spin locks can be used only under the following strictly limited circumstances:

The protected resource must be accessed quickly and without complicated interactions with other code.
The critical section code cannot be paged out of memory, cannot make references to pageable data, cannot call external procedures (including system services), and cannot generate interrupts or exceptions.

These restrictions are confining and cannot be met under all circumstances. Furthermore, the executive needs to perform other types of synchronization in addition to mutual exclusion and it must also provide synchronization mechanisms to user mode.

The kernel furnishes additional synchronization mechanisms to the executive in the form of kernel objects, known collectively as dispatcher objects. A thread can synchronize with a dispatcher object by waiting on the object's handle. Doing so causes the kernel to suspend the thread and change its dispatcher state from running to waiting, as highlighted in Figure 7-14. The kernel removes the thread from the dispatcher ready queue and no longer considers it for execution.

A thread cannot resume its execution until the kernel changes its dispatcher state from waiting to ready. This change occurs when the dispatcher object whose handle the thread is waiting on also undergoes a state change, from the nonsignaled state to the signaled state (when a thread sets an event object, for example). The kernel is responsible for both types of transitions. Some of the kernel dispatcher objects and the system events that induce their state changes are illustrated in Figure 7-15 on the next page.

Each type of dispatcher object provides a specialized type of synchronization capability. For example, mutex objects provide mutual exclusion, whereas semaphores act as a gate through which a variable number of threads can pass—useful when a number of identical resources are available. Events can be used either to announce that some action has occurred or to implement mutual exclusion. Event pairs are the the kernel's means of supporting

![](images/page_260_image_4.webp)

<details>
<summary>flowchart</summary>

This flowchart illustrates the thread execution process for an object handling task, showing how threads are sent to the object, waiting, and then set the object to be signaled.
</details>

Figure 7-14. Waiting on a Dispatcher Object

![](images/page_261_image_1.webp)

<details>
<summary>flowchart</summary>

```mermaid
graph LR
  subgraph Dispatcher Object
    Muxex["Mutex\n(kernel-mode use only)"]
    Mutant["Mutant\n(exported to user mode)"]
    Semaphore["Semaphore"]
    Event["Event"]
    Event_Pair["Event Pair"]
    Timer["Timer"]
    Thread["Thread"]
  end

  subgraph State Change
  Muxex -->|"Owning thread releases the mutex."| Signaled
  Mutant -->|"Resumed thread acquires the mutex."| Signaled
  Semaphore -->|"One thread releases the semaphore, freeing a resource."| Signaled
  Event -->|"A thread sets the event."| Signaled
  EventPair["Event Pair"] -->|"Dedicated thread sets one event in the event pair."| Signaled
  Timer -->|"Timer expires."| Signaled
  Thread -->|"Thread terminates."| Signaled
  end

  subgraph Effect of Signed State on Waiting Threads
  Muxex -->|"Kernel resumes one waiting thread."| Signaled
  Mutant -->|"Kernel resumes one waiting thread."| Signaled
  Semaphore -->|"Kernel resumes one or more waiting threads."| Signaled
  Event -->|"Kernel resumes one or more waiting threads."| Signaled
  EventPair -->|"Kernel resumes waiting dedicated thread."| Signaled
  Timer -->|"Kernel resumes all waiting threads."| Signaled
  Thread -->|"Kernel resumes all waiting threads."| Signaled
  end
```
</details>

Figure 7-15. Selected Kernel Dispatcher Objects

quick LPC, the optimized form of message passing used by the Win32 subsystem. Timers “go off” when a set amount of clock time has passed. A thread can wait on another thread to terminate, which is useful for synchronizing the activities of two cooperating threads. Together the kernel dispatcher objects provide the executive with great flexibility in synchronizing its execution.

The user-visible synchronization objects described in Chapter 4, “Processes and Threads,” acquire their synchronization capabilities from kernel dispatcher objects. Each user-visible object that supports synchronization encapsulates at least one kernel dispatcher object. The following example of setting an event illustrates how synchronization interacts with thread dispatching:

1. A user-mode thread waits on an event object's handle.
2. The kernel changes the thread's scheduling state from ready to waiting and then adds the thread to a list of threads waiting for the event.
3. Another thread sets the event.
4. The kernel marches down the list of threads waiting on the event. If a thread's conditions for waiting are satisfied,$^{5}$ the kernel changes the thread's state from waiting to ready. If it is a variable-priority thread, the kernel might also boost its execution priority.
5. Because a new thread has become ready to execute, the dispatcher reschedules. If it finds a running thread with a lower priority than that of the newly ready thread, it preempts the lower-priority thread, issuing a software interrupt to initiate a context switch to the higher-priority thread.
6. If no processor can be preempted, the dispatcher places the ready thread in the dispatcher ready queue to be scheduled later.

## 7.5 Power Failure Recovery

A major goal in designing Windows NT was to make it a robust, reliable operating system. One might ask, then, how far should reliability go? Although the exception-handling architecture helps to protect the system's reliability from the inside, what happens when external conditions intrude and threaten an operating system's integrity? One form of external threat is that of lawless users who attempt to bypass system security measures. Another potential threat are programs that run amok and exhaust system resources. The Windows NT security architecture addresses the first concern, and resource quota limits help to thwart the second problem. However, another area of vulnerability remains: power failure.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">5. Some threads might be waiting for more than one object, so they continue waiting.</span></small>

The NT kernel reserves the second-highest interrupt priority for power failure. A power failure interrupt notifies the operating system when a change in the power supply occurs so that it can shut down as gracefully as possible. If the operating system didn't shut down, all processing in progress would be lost when the power failed. Executing programs might or might not complete and might or might not leave the persistent resources they use, such as files, in a recoverable state.

When power fails, an operating system has just enough time to initiate an orderly shutdown of the system. If the computer is equipped with a backup battery for memory, data can be restored from memory when power returns. Jobs that were in progress can be either restarted or continued, depending on their state when the power failed. (Of course, if no battery backup exists, this sort of recovery is not possible.)

Reloading volatile registers and resuming execution is not sufficient for full system recovery. Because I/O devices work independently from the rest of the operating system, they require the following kernel support to recover from a power failure:

- They must be reinitialized when the power returns after an outage.
- They must be able to determine whether the power has failed.

Two kernel control objects provide these capabilities. The power notify object allows device drivers to register a power recovery routine that the kernel calls when the power returns. The driver decides what the routine should do, but in general, it performs operations such as reinitializing a device and restarting I/O operations that were interrupted.

To register a power recovery routine, a driver creates a power notify object, calling the kernel to initialize it with a pointer to the power recovery routine, and then calls the kernel again to insert the object into a kernel-managed queue. When the power returns, the kernel traverses the queue, calling each power recovery routine in order.

The kernel supplies another control object used by device drivers, called a power status object. By creating a power status object and inserting it into another kernel-defined queue, a device driver can determine, before it performs uninterruptible operations (such as storing data in a device register), whether the power has already failed. If it has, the driver does not proceed with the operation. Chapter 8 provides more information on these I/O-related topics.

## 7.6 In Conclusion

The NT kernel is the hub of all activity in Windows NT. It maintains control over the processor by scheduling and dispatching threads for execution, responding to interrupts and exceptions, and implementing low-level synchronization mechanisms for use by itself and by other parts of the executive. The rest of the NT executive relies on kernel-provided functions and primitives upon which it builds its operating system policies and makes capabilities available to user mode.

Kernel primitives include a series of objects that executive objects encapsulate. The kernel control objects enable a variety of special operating system functions, whereas the kernel dispatcher objects are primitives with built-in synchronization capabilities. Synchronization, both inside and outside the kernel, is critical to the correct functioning of the operating system. The task is particularly challenging when the operating system runs on multiprocessor computers. The kernel synchronizes its own execution to work correctly, and the mechanisms it provides allow the rest of the executive to do the same.

Among its other duties, the kernel lends special assistance to the I/O system. It provides objects and functions that device drivers use to synchronize their execution across multiple processors and to recover I/O operations after power failures occur. The I/O system and its connection to the NT kernel are topics explored more fully in the following chapter.