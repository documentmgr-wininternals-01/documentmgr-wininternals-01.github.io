# System Mechanisms

Microsoft Windows NT provides several base mechanisms that kernel-mode components such as the executive, the kernel, and device drivers use. This chapter explains the following system mechanisms and describes how they are used:

\- Trap dispatching, including interrupts, deferred procedure calls (DPCs), asynchronous procedure calls (APCs), exception dispatching, and system service dispatching

■ The executive object manager (briefly introduced in Chapter 1)

■ Synchronization, including spinlocks, kernel dispatcher objects, and how waits are implemented

■ Miscellaneous mechanisms such as Windows NT global flags

■ Local procedure calls (LPCs)

## Trap Dispatching

Interrupts and exceptions are operating system conditions that divert the processor to code outside the normal flow of control. Either hardware or software can detect them. The term trap refers to a processor's mechanism for capturing an executing thread when an exception or an interrupt occurs, switching it from user mode into kernel mode, and transferring control to a fixed location in the operating system. In Windows NT, the processor transfers control to the kernel's trap handler, a module that acts as a switchboard, fielding exceptions and interrupts detected by the processor and transferring control to code that handles the condition. Figure 3-1 on the following page illustrates some of the conditions that activate the trap handler and the modules the trap handler calls to service them.

![](images/page_107_image_1.webp)

Figure 3-1 Trap dispatching

The kernel distinguishes between interrupts and exceptions in the following way. An interrupt is an asynchronous event (one that can occur at any time) that is unrelated to what the processor is executing. Interrupts are generated primarily by I/O devices, processor clocks, or timers, and they can be enabled (turned on) or disabled (turned off). An exception, in contrast, is a synchronous condition that results from the execution of a particular instruction. Running the same program with the same data under the same conditions can reproduce exceptions. Examples of exceptions include memory access violations, certain debugger instructions, and divide-by-zero errors. The kernel also regards system service calls as exceptions (although technically they're system traps).

Either hardware or software can generate exceptions and interrupts. For example, a bus error exception is caused by a hardware problem, whereas a divide-by-zero exception is the result of a software bug. Likewise, an I/O device can generate an interrupt, or the kernel itself can issue a software interrupt (such as an APC or DPC, described later in this section).

When invoked, the trap handler disables interrupts briefly while it records the machine state (information that would be wiped out if another interrupt or exception occurred). It creates a trap frame in which it stores the execution state of the interrupted thread. This information allows the kernel to resume execution of the thread after handling the interrupt or the exception. The trap frame is usually a subset of a thread's complete context. (Thread context is described in Chapter 4.)

The trap handler resolves some problems (such as some virtual address exceptions) itself, but in most cases, it determines the condition that occurred and transfers control to other kernel or executive modules. For example, if the condition was a device interrupt, the kernel transfers control to the interrupt service routine (ISR) that the device driver provided for the interrupting device. If the condition was caused by a call to a system service, the trap handler transfers control to the system service code in the executive. The remaining exceptions are fielded by the kernel's own exception dispatcher. The following sections describe interrupt, exception, and system service dispatching in greater detail.

## Interrupt Dispatching

Hardware-generated interrupts typically originate from I/O devices that must notify the processor when they need service. Interrupt-driven devices allow the operating system to get the maximum use out of the processor by overlapping central processing with I/O operations. The processor starts an I/O transfer to or from a device and then executes other threads while the device completes the transfer. When the device is finished, it interrupts the processor for service. Pointing devices, printers, keyboards, disk drives, and network cards are generally interrupt driven.

System software can also generate interrupts. For example, the kernel can issue a software interrupt to initiate thread dispatching and to asynchronously break into the execution of a thread. The kernel can also disable interrupts so that the processor isn't interrupted, but it does so only infrequently—at critical moments while it's processing an interrupt or dispatching an exception, for example.

A submodule of the kernel's trap handler, called the interrupt dispatcher, responds to interrupts. It determines the source of an interrupt and transfers control either to an external routine (the ISR) that handles the interrupt or to an internal kernel routine that responds to the interrupt. Device drivers supply ISRs to service device interrupts, and the kernel provides interrupt handling routines for other types of interrupts.

In the following subsections, you'll find out about the types of interrupts the kernel supports, the way device drivers interact with the kernel (as a part of interrupt processing), and the software interrupts the kernel recognizes (plus the kernel objects that are used to implement them).

## Interrupt Types and Priorities

Different processors are capable of recognizing different numbers and types of interrupts. The interrupt dispatcher maps hardware-interrupt levels onto a standard set of interrupt request levels (IRQLs) recognized by the operating system.

IRQL priority levels have a completely different meaning than thread-scheduling priorities (which are described in Chapter 4). A scheduling priority is an attribute of a thread, whereas an IRQL is an attribute of an interrupt source, such as a keyboard or a mouse. In addition, each processor has an IRQL setting that changes as operating system code executes.

The kernel defines a set of portable IRQLs, which it can augment if a processor has special interrupt-related features (a second clock, for example). These IRQL levels are not the same as interrupt requests (IRQs) on an x86 system—the x86 architecture doesn't implement the concept of IRQLs in hardware (Alpha does). IRQLs rank interrupts by priority. Interrupts are serviced in priority order, and a higher-priority interrupt preempts the servicing of a lower-priority interrupt. Figure 3-2 shows the mapping of the portable IRQLs to the Alpha and x86 architectures.

The IRQLs from high level down through device level are reserved for hardware interrupts. Dispatch/DPC-level and APC-level interrupts are software interrupts that the kernel and device drivers generate. (DPCs and APCs are explained in more detail later in the chapter.) The low IRQL (also called passive level) isn't really an interrupt level at all; it's the setting at which normal thread execution takes place and all interrupts are allowed to occur.

![](images/page_109_image_6.webp)

Figure 3-2

Interrupt request levels (IRQLs)

Each processor's IRQL setting determines which interrupts that processor can receive. IRQLs are also used to synchronize access to kernel-mode data structures. (You'll find out more about synchronization later in the chapter.) As a kernel-mode thread runs, it raises or lowers the processor's IRQL. As Figure 3-3 illustrates, interrupts from a source with an IRQL above the current setting interrupt the processor, whereas interrupts from sources with IRQLs equal to or below the current level are blocked, or masked, until an executing thread lowers the IRQL.

![](images/page_110_image_3.webp)

Figure 3-3
Masking interrupts .

A kernel-mode thread raises and lowers the IRQL of the processor on which it is running, depending on what it's trying to do. For example, when an interrupt occurs, the trap handler (or perhaps the processor) raises the processor's IRQL to the assigned IRQL of the interrupt source. This elevation blocks all interrupts at and below that IRQL (on that processor only), which ensures that the processor servicing the interrupt is not waylaid by an interrupt at the same or a lower level. The masked interrupts are either handled by another processor or held back until the IRQL drops. Because changing a processor's IRQL has such a significant effect on system operation, the change can be made only in kernel mode—user-mode threads can't change the processor's IRQL.

Each interrupt level has a specific purpose. For example, the kernel issues an interprocessor interrupt in order to request that another processor perform an action, such as dispatching a particular thread for execution or updating its translation look-aside buffer cache. The system clock generates an interrupt at regular intervals, and the kernel responds by updating the clock and measuring thread execution time. If a hardware platform supports two clocks, the kernel adds another clock interrupt level to measure performance. The HAL provides a number of interrupt levels for use by interrupt-driven devices; the exact number varies with the processor and system configuration. The kernel uses software interrupts (described later in this chapter) to initiate thread scheduling and to asynchronously break into a thread's execution.

## Interrupt Processing

When an interrupt occurs, the trap handler saves the machine's state and then calls the interrupt dispatcher with interrupts disabled. The interrupt dispatcher immediately raises the processor's IRQL to the level of the interrupt source to mask interrupts at and below that level while interrupt servicing is in progress. It then reenables interrupts so that higher-priority interrupts can still be serviced.

Windows NT uses an interrupt dispatch table (IDT) to locate the routine that will handle a particular interrupt. The IRQL of the interrupting source serves as a table index, and table entries point to the interrupt-handling routines, as shown in Figure 3-4.

On x86 systems, the IDT is a hardware structure pointed to by the processor control region (PCR), whereas on Alpha systems, the IDT is a software structure filled in at system initialization. The PCR and its extension the processor control block (PRCB) contain information about the state of each processor in the system. The kernel and the hardware abstraction layer (HAL) use this information to perform architecture-specific and machine-specific actions. The structures include such information as the currently running thread, the next thread selected to run, the interrupt level of the processor, and so forth. On Alpha systems, the PCR includes information on the version of the PAL-code (“Privileged Architecture Library”—the Alpha operating system–specific support code that is similar to BIOS libraries), the sizes of the various processor caches, the address of the machine check handler, and so forth. The PCR and PRCB structures are defined publicly in the Windows NT Device Driver Kit (DDK) header file ntddk.h, so you can examine that file for a complete definition of these structures.

![](images/page_112_image_1.webp)

## Figure 3-4

Servicing an interrupt

On x86 systems, external I/O interrupts actually come into one of the lines on an interrupt controller. The controller in turn interrupts the processor on a single line. Once the processor is interrupted, it queries the controller to get the interrupt vector. The processor uses this vector to index into the hardware IDT and to transfer control to the appropriate interrupt dispatch routine. Although the x86 architecture can support up to 256 interrupt lines, the number of lines a particular machine can support is determined by the design of the interrupt controller the machine uses. Most x86 PCs have interrupt controllers that use 16 interrupt lines.

On Alpha systems, when an interrupt occurs, PALcode determines the vector at which the interrupt occurred. The PALcode makes this determination in a processor-specific manner using system-specific information from the HAL. The PALcode also disables interrupts appropriately so that it can pass control to the kernel. Once the PALcode has determined the vector at which the interrupt occurred and disabled further interrupts, it calls the kernel, passing the vector. The kernel uses this vector to index into the IDT and jump to the appropriate interrupt dispatch routine.

![](images/page_113_image_1.webp)

## EXPERIMENT: Viewing the Processor Control Region

You can view the contents of the PCR with the kernel debugger using the !pcr command. The following example is from an x86 system. (You won't be able to view the PRCB on an x86 system because the kernel debugger doesn't have a !pcrb command; you can, however, view the PRCB on an Alpha system.)

```txt
> !pcr
PCR Processor 0 @ffdff000
    NtTib.ExceptionList: 8014896c
        NtTib.StackBase: 80148c50
        NtTib.StackLimit: 80145cc0
    NtTib.SubSystemTib: 00000000
        NtTib.Version: 00000000
    NtTib.UserPointer: 00000000
        NtTib.SelfTib: 00000000

        SelfPcr: ffdff000
            Prcb: ffdff120
            Irql: 0000001c
                IRR: 00000004
                IDR: ffff28d0
        InterruptMode: 00000000
            IDT: 80036400
            GDT: 80036000
            TSS: 80264000

        CurrentThread: 80145a80
            NextThread: 00000000
            IdleThread: 80145a80
```

After the service routine executes, the interrupt dispatcher lowers the processor's IRQL to where it was before the interrupt occurred and then loads the saved machine state. The interrupted thread resumes executing where it left off. When the kernel lowers the IRQL, lower-priority interrupts that were blocked might materialize. If this happens, the kernel repeats the process to handle the new interrupt.

Each processor has a separate IDT so that different processors can run different ISRs, if appropriate. For example, in a multiprocessor system, each processor receives the clock interrupt, but only one processor updates the system clock in response to this interrupt. All the processors, however, use the interrupt to measure thread quantum and to initiate rescheduling when a thread's quantum ends. Similarly, some system configurations might require that a particular processor handle certain device interrupts.

Most of the routines that handle interrupts reside in the kernel. The kernel updates the clock time, for example, and shuts down the system when a power-level interrupt occurs. External devices such as keyboards, pointing devices, and disk drives, however, also generate many interrupts. Therefore, device drivers need a way to tell the kernel which routine to call when a device interrupt occurs.

The kernel provides a portable mechanism—a kernel control object called an interrupt object—that allows device drivers to register ISRs for their devices. An interrupt object contains all the information the kernel needs to associate a device ISR with a particular level of interrupt, including the address of the ISR, the IRQL at which the device interrupts, and the entry in the kernel's IDT with which the ISR should be associated. When an interrupt object is initialized, a few instructions of assembly language code, called the dispatch code, are stored in the object. When an interrupt occurs, this code is executed. This interrupt-object resident code calls the real interrupt dispatcher, passing it a pointer to the interrupt object. The interrupt object contains information this second dispatcher routine needs in order to locate and properly call the ISR the device driver provides. This two-step process is required because there is no way to pass a pointer to the interrupt object (or any other argument for that matter) on the initial dispatch since the initial dispatch is done by hardware.

Associating an ISR with a particular level of interrupt is called connecting an interrupt object, and dissociating an ISR from an IDT entry is called disconnecting an interrupt object. These operations, accomplished by calling a kernel function, allow a device driver to “turn on” an ISR when the driver is loaded into the system and to “turn off” the ISR if the driver is unloaded.

Using the interrupt object to register an ISR prevents device drivers from fiddling directly with interrupt hardware (which differs among processor architectures) and from needing to know any details about the IDT. This kernel feature aids in creating portable device drivers because it eliminates the need to code in assembly language or to reflect processor differences in device drivers.

Interrupt objects provide other benefits as well. By using the interrupt object, the kernel can synchronize the execution of the ISR with other parts of a device driver that might share data with the ISR. (See Chapter 7 for more information about how device drivers respond to interrupts.) Furthermore, interrupt objects allow the kernel to easily call more than one ISR for any interrupt level. If multiple device drivers create interrupt objects and connect them to the same IDT entry, the interrupt dispatcher calls each routine when an interrupt occurs at the specified interrupt line. This capability allows the kernel to easily support “daisy-chain” configurations, in which several devices interrupt on the same interrupt line.

## Software Interrupts

Although hardware generates most interrupts, the Windows NT kernel also generates software interrupts for a variety of tasks, including these:

■ Initiating thread dispatching

\- Handling timer expiration

■ Asynchronously executing a procedure in the context of a particular thread

■ Supporting asynchronous I/O operations

These tasks are described in the following subsections.

Dispatch or deferred procedure call (DPC) interrupts When a thread can no longer continue executing, perhaps because it has terminated or because it voluntarily enters a wait state, the kernel calls the dispatcher directly to effect an immediate context switch. Sometimes, however, the kernel detects that rescheduling should occur when it is deep within many layers of code. In this situation, the ideal solution is to request dispatching but defer its occurrence until the kernel completes its current activity. Using a DPC software interrupt is a convenient way to achieve this delay.

The kernel always raises the processor's IRQL to dispatch/DPC level or above when it needs to synchronize access to shared kernel structures. This disables additional software interrupts and thread dispatching. When the kernel detects that dispatching should occur, it requests a dispatch/DPC-level interrupt; but because the IRQL is at or above that level, the processor holds the interrupt in check. When the kernel completes its current activity, it lowers the IRQL below dispatch/DPC level, and the dispatch interrupt surfaces.

Activating the thread dispatcher by using a software interrupt is a way to defer dispatching until conditions are right. However, Windows NT uses software interrupts to defer other types of processing as well.

In addition to thread dispatching, the kernel also processes deferred procedure calls (DPCs) at this IRQL. A DPC is a function that performs a system task—a task that is less important than the current one. The functions are called deferred because they might not execute immediately.

DPCs provide the operating system with the capability to generate an interrupt and execute a system function in kernel mode. The kernel uses DPCs to process timer expiration (and release threads waiting on the timers) and to reschedule the processor after a thread's quantum expires. Device drivers use DPCs to complete I/O requests. (See Chapter 7 for more information on DPCs and the I/O system.)

A DPC is represented by a DPC object, a kernel control object that is not visible to user-mode programs but is visible to device drivers and other system code. The most important piece of information the DPC object contains is the address of the system function that the kernel will call when it processes the DPC interrupt. DPC routines that are waiting to execute are stored in a kernel-managed queue called the DPC queue. To request a DPC, system code calls the kernel to initialize a DPC object and then places it in the DPC queue.

Placing a DPC in the DPC queue prompts the kernel to request a software interrupt at dispatch/DPC level. Because DPCs are generally queued by software running at a higher IRQL, the requested interrupt doesn't surface until the kernel lowers the IRQL to APC level or low level. DPC processing is depicted in Figure 3-5.

![](images/page_116_image_4.webp)

Figure 3-5 Delivering a DPC

Because user-mode threads execute at low IRQL, the chances are good that a DPC will interrupt the execution of an ordinary user's thread. DPC routines execute without regard to what thread is running, meaning that when a DPC routine runs, it can't assume what process address space is currently mapped. DPC routines can call kernel functions, but they can't call system services, generate page faults, or create or wait on objects. They can, however, access nonpaged system memory addresses, since system address space is always mapped regardless of what the current process is.

DPCs are provided primarily for device drivers, but the kernel uses them too. The kernel most frequently uses a DPC to handle quantum expiration. At every tick of the system clock, an interrupt occurs at clock IRQL. The clock interrupt handler (running at clock IRQL) updates the system time and then decrements a counter that tracks how long the current thread has run. When the counter reaches zero, the thread's time quantum has expired and the kernel might need to reschedule the processor, a lower-priority task that should be done at dispatch/DPC IRQL. The clock interrupt handler queues a DPC to initiate thread dispatching and then finishes its work and lowers the processor's IRQL. Because the DPC interrupt has a lower priority than do device interrupts, any pending device interrupts that surface are handled before the DPC interrupt occurs.

Asynchronous procedure call (APC) interrupts Asynchronous procedure calls (APCs) provide a way for user programs and/or system code to execute code in the context of a particular user thread (and hence a particular process

![](images/page_117_image_4.webp)

## EXPERIMENT: Monitoring Interrupt and DPC Activity

Using Performance Monitor, you can watch the percentage of time your system spends on handling interrupts and DPCs. The processor object and the system object both have % Interrupt Time and % DPC Time counters, which means you can monitor the activity on a per-CPU or a systemwide basis. These objects also have counters to measure the number of interrupts and DPCs per second.

One situation in which you might want to look at these counters is if your system is spending an inordinate amount of time in kernel mode and you can't attribute all the kernel-mode CPU time to processes. If total kernel-mode time is greater than the total kernel time of all processes, the remaining time has to be interrupts or DPCs, because time spent at interrupt level and DPC level is not charged to any thread or process.

address space). Because APCs are queued to execute in the context of a particular thread and run at an IRQL less than 2, they don't operate under the same restrictions as a DPC. An APC routine can acquire resources (objects), wait on object handles, incur page faults, and call system services.

Like DPCs, APCs are described by a kernel control object, called an APC object. APCs waiting to execute reside in a kernel-managed APC queue. Unlike the DPC queue, which is systemwide, the APC queue is thread-specific—each thread has its own APC queue. When asked to queue an APC, the kernel inserts it into the queue belonging to the thread that will execute the APC routine. The kernel, in turn, requests a software interrupt at APC level, and when the thread eventually begins running, it executes the APC.

There are two kinds of APCs: user mode and kernel mode. Kernel-mode APCs don't require "permission" from a target thread to run in that thread's context, as user-mode APCs do. Kernel-mode APCs interrupt a thread and execute a procedure without the thread's intervention or consent.

The executive uses kernel-mode APCs to perform operating system work that must be completed within the address space (in the context) of a particular thread. It can use kernel-mode APCs to direct a thread to stop executing an interruptible system service, for example, or to record the results of an asynchronous I/O operation in a thread's address space. Environment subsystems use kernel-mode APCs to make a thread suspend or terminate itself or to get or set its user-mode execution context. The POSIX subsystem uses kernel-mode APCs to emulate the delivery of POSIX signals to POSIX processes.

Device drivers also use kernel-mode APCs. For example, if an I/O operation is initiated and a thread goes into a wait state, another thread in another process can be scheduled to run. When the device finishes transferring data, the I/O system must somehow get back into the context of the thread that initiated the I/O so that it can copy the results of the I/O operation to the buffer in the address space of the process containing that thread. The I/O system uses a kernel-mode APC to perform this action. (The use of APCs in the I/O system is discussed in more detail in Chapter 7.)

Several Win32 APIs, such as ReadFileEx, WriteFileEx, and QueueUserAPC, use user-mode APCs. For example, the ReadFileEx and WriteFileEx functions allow the caller to specify a completion routine to be called when the I/O operation finishes. The I/O completion is implemented by queueing an APC to the thread that issued the I/O. However, the callback to the completion routine doesn't necessarily take place when the APC is queued, because user-mode APCs are delivered to a thread only when it's in an alertable wait state. A thread can enter a wait state either by waiting on an object handle and specifying that its wait is alertable (with the Win32 WaitForMultipleObjectsEx function) or by testing directly whether it has a pending APC (using SleepEx). In both cases, if a user-mode APC is pending, the kernel interrupts (alerts) the thread, transfers control to the APC routine, and resumes the thread's execution when the APC routine completes.

APC delivery can reorder the wait queues—the lists of which threads are waiting on what, and in what order they are waiting. (Wait resolution is described later in this chapter.) If the thread was in a wait state when an APC is delivered, after the APC routine completes, the wait is reissued or reexecuted. If the wait is still not resolved, the thread returns to the wait state, but now it will be at the end of the list of objects it is waiting on. For example, because APCs are used to suspend a thread from execution, if the thread was waiting on any objects, its wait will be removed until the thread is resumed, after which it will be at the end of the list for the objects it was waiting on. For further details on the queue wait order, see the Win32 Software Development Kit (SDK) Knowledge Base article Q125657 “Mutex Wait Is FIFO But Can Be Interrupted” (which you can find at http://support.microsoft.com/support/ or on the MSDN Library CD-ROMs).

## Exception Dispatching

In contrast to interrupts, which can occur at any time, exceptions are conditions that result directly from the execution of the program that is running. Win32 introduced a facility known as structured exception handling, which allows applications to gain control when exceptions occur. The application can then either fix the condition and return to the place the exception occurred, unwind the stack (thus terminating execution of the subroutine that raised the exception), or declare back to the system that the exception isn't recognized, and to continue searching for an exception handler that might process the exception. This section assumes you're familiar with the basic concepts behind Win32 structured exception handling—if you're not, you should read the overview in the Win32 API reference documentation on the Platform SDK or Chapter 16 in Jeffrey Richter's book Advanced Windows (third edition, Microsoft Press, 1997) before proceeding. Keep in mind that although exception handling is made accessible through language extensions (for example, the \_\_try construct in Microsoft Visual C++), it is a system mechanism and hence is not language-specific. Other examples of consumers of Windows NT exception handling include C++ and Java exceptions.

All exceptions, except those simple enough to be resolved by the trap handler, are serviced by a kernel module called the exception dispatcher. The exception dispatcher's job is to find an exception handler that can "dispose of" the exception. Examples of architecture-independent exceptions that the kernel defines include memory access violations, integer divide-by-zero, integer overflow, floating-point exceptions, and debugger breakpoints. For a complete list of architecture-independent exceptions, consult the Win32 API reference documentation.

The kernel traps and handles some of these exceptions transparently to user programs. For example, encountering a debugger breakpoint while executing a program being debugged generates an exception, which the kernel handles by calling the debugger. The kernel handles certain other exceptions by returning an unsuccessful status code to the caller.

A few exceptions are allowed to filter back, untouched, to user mode. For example, a memory access violation or an arithmetic overflow generates an exception that the operating system doesn't handle. An environment subsystem can establish frame-based exception handlers to deal with these exceptions. The term frame-based refers to an exception handler's association with a particular procedure activation. When a procedure is invoked, a stack frame representing that activation of the procedure is pushed onto the stack. A stack frame can have one or more exception handlers associated with it, each of which protects a particular block of code in the source program. When an exception occurs, the kernel searches for an exception handler associated with the current stack frame. If none exists, the kernel searches for an exception handler associated with the previous stack frame, and so on, until it finds a frame-based exception handler. If no exception handler is found, the kernel calls its own default exception handlers.

When an exception occurs, whether it is explicitly raised by software or implicitly raised by hardware, a chain of events begins in the kernel. The CPU hardware transfers control to the kernel trap handler, which creates a trap frame (as it does when an interrupt occurs). The trap frame will allow the system to resume where it left off if the exception is resolved. The trap handler also creates an exception record that contains the reason for the exception and other pertinent information.

If the exception occurred in kernel mode, the exception dispatcher simply calls a routine to locate a frame-based exception handler that will handle the exception. Because unhandled kernel-mode exceptions are considered fatal operating system errors, you can assume that the dispatcher always finds an exception handler.

If the exception occurred in user mode, the exception dispatcher does something more elaborate. As you'll see in Chapter 4, the Win32 subsystem has a debugger port and an exception port to receive notification of user-mode exceptions in Win32 processes. The kernel uses these in its default exception handling, as illustrated in Figure 3-6.

![](images/page_121_image_1.webp)

Figure 3-6 Dispatching an exception

Debugger breakpoints are common sources of exceptions. Therefore, the first action the exception dispatcher takes is to see whether the process that incurred the exception has an associated debugger process. If so, it sends the first-chance debug message (via an LPC port) to the debugger port associated with the process that incurred the exception. (The message is sent to the session manager process, which then dispatches it to the appropriate debugger process.)

If the process has no debugger process attached, or if the debugger doesn't handle the exception, the exception dispatcher switches into user mode and calls a routine to find a frame-based exception handler. If none is found, or if none handles the exception, the exception dispatcher switches back into kernel mode and calls the debugger again to allow the user to do more debugging. (This is called the second-chance notification.)

All Win32 threads have an exception handler declared at the top of the stack that processes unhandled exceptions. This exception handler is declared in the internal Win32 start-of-process or start-of-thread function. The start-of-process function runs when the first thread in a process begins execution. It calls the main entry point in the image. The start-of-thread function runs when a user creates additional threads. It calls the user-supplied thread start routine specified in the CreateThread call.

![](images/page_122_image_1.webp)

## EXPERIMENT: Viewing the Real User Start Address for Win32 Threads

The fact that each Win32 thread begins execution in a system-supplied function (and not the user-supplied function) explains why the start address for thread 0 is the same for every Win32 process in the system (and why the start addresses for secondary threads are also the same). The start address for thread 0 in Win32 processes is the Win32 start-of-process function; the start address for any other threads would be the Win32 start-of-thread function. To see the user-supplied function address, use the Tlist utility in the Windows NT Resource Kit. Type Tlist process-name or Tlist process-id to get the detailed process output that includes this information. For example, compare the thread start addresses for the Windows NT Explorer process as reported by Pstat and Tlist:

```batch
C:\> pstat
:
pid: 96 pri: 8 Hnd: 63 Pf: 7573 Ws: 1796K explorer.exe
tid pri Ctx Swtch StrtAddr User Time Kernel Time State
95 14 21525 77f052cc 0:00:09.373 0:00:45.745 Wait:UserRequest
56 14 988 77f052c0 0:00:00.020 0:00:00.140 Wait:UserRequest
3e 14 108 77f052c0 0:00:00.010 0:00:00.010 Wait:LpcReceive
b3 8 2397 77f052c0 0:00:01.992 0:00:04.496 Wait:UserRequest
:
```

```yaml
C:\> tlist explorer
150 explorer.exe      Program Manager
  CWD:     C:\WINNT\Profiles\Administrator\Desktop\
  CmdLine: Explorer.exe
  VirtualSize:   25348 KB   PeakVirtualSize:   31052 KB
  WorkingSetSize:  1804 KB   PeakWorkingSetSize:  3276 KB
  NumberOfThreads: 4
    149 Win32StartAddr:0x01009dbd LastErr:0x0000007e State:Waiting
    86 Win32StartAddr:0x77c5d4a5 LastErr:0x00000000 State:Waiting
    62 Win32StartAddr:0x00000977 LastErr:0x00000000 State:Waiting
    179 Win32StartAddr:0x0100d8d4 LastErr:0x00000002 State:Waiting
```

The start address of thread 0 reported by Pstat is the internal Win32 start-of-process function; the start addresses for threads 1 through 3 are the internal Win32 start-of-thread functions. Tlist, on the other hand, shows the user-supplied Win32 start address (the user function called by the internal Win32 start function).

The generic code for these internal start functions is shown here:

```txt
void Win32StartOfProcess(
    LPTHREAD_START_ROUTINE lpStartAddr,
    LPVOID lpvThreadParm){
    __try {
        DWORD dwThreadExitCode = lpStartAddr(lpvThreadParm);
        ExitThread(dwThreadExitCode);
    } __except(UnhandledExceptionFilter(
        GetExceptionInformation())) {
        ExitProcess(GetExceptionCode());
    }
}
```

Notice that the Win32 unhandled exception filter is called if the thread has an exception that it doesn't handle. This function looks in the registry in the HKLM\Software\Microsoft\Windows NT\CurrentVersion\AeDebug key to determine whether to run a debugger immediately or to ask the user first. The default "debugger" on Windows NT is DRWTSN32.EXE (Dr. Watson), which isn't really a debugger but rather a postmortem tool that captures the state of the application "crash" and records it in a log file. If you have a compiler such as Visual C++ installed, the debugger that is to be run is changed to MSDEV.EXE so you can debug programs that incur unhandled exceptions.

If the debugger isn't running and no frame-based handlers are found, the kernel sends a message to the exception port associated with the thread's process. This exception port, if one exists, was registered by the environment subsystem that controls this thread. The exception port gives the environment subsystem, which presumably is listening at the port, the opportunity to translate the exception into an environment-specific signal or exception. For example, when POSIX gets a message from the kernel that one of its threads generated an exception, the POSIX subsystem sends a POSIX-style signal to the thread that caused the exception. However, if the kernel progresses this far in processing the exception and the subsystem doesn't handle the exception, the kernel executes a default exception handler that simply terminates the process whose thread caused the exception.

![](images/page_123_image_5.webp)

## EXPERIMENT: Viewing Exception Activity

You can monitor the exception-dispatching rate on your system with Performance Monitor. Enter chart view, press Ctrl-I to add a counter to the chart, select the System object, select the Exception Dispatches/Sec counter, and then click the Add button to add the counter to the chart.

## System Service Dispatching

As Figure 3-1 illustrated, the kernel's trap handler dispatches interrupts, exceptions, and system service calls. In the preceding sections, you saw how interrupt and exception handling work; in this section, you'll learn about system services. A system service dispatch is triggered as a result of executing a syscall instruction on Alpha processors or an int 2E on Intel x86 processors. Both of these instructions cause a system trap, which causes the executing thread to transition into kernel mode and enter the system service dispatcher. A numeric argument indicates the system service number being requested. As Figure 3-7 illustrates, the kernel uses this argument to locate the system service information in the system service dispatch table. This table is similar to the interrupt dispatch table described earlier in the chapter except that each entry contains a pointer to a system service rather than to an interrupt handling routine.

![](images/page_124_image_3.webp)

Figure 3-7

System service exceptions

The system service dispatcher verifies the correct minimum number of arguments and copies the caller's arguments from the thread's user-mode stack to its kernel-mode stack (so that the user can't change the arguments willy-nilly) and then executes the system service. If the arguments passed to a system service point to buffers in user space, these buffers must be probed for accessibility before kernel-mode code can copy data to or from them.

As you'll see in Chapter 4, each thread has a pointer to its system service table. Windows NT has two built-in system service tables (though more can be supported). The primary default table defines the core executive system services implemented in NTOSKRNL.EXE. The other table includes the Win32 USER and GDI services implemented in the kernel-mode part of the Win32 subsystem, WIN32K.SYS. The first time a Win32 thread calls a Win32 USER or GDI service, the address of the thread's system service table is changed to point to a table that includes the Win32 USER and GDI services.

The system service dispatch instructions for Windows NT executive services exist in the system library NTDLL.DLL. Subsystem DLLs call functions in NTDLL to implement their documented functions. The exception is Win32 USER and GDI functions, in which the system service dispatch instructions are implemented directly in USER32.DLL and GDI32.DLL—there is no NTDLL-DLL in the middle. These two cases are shown in Figure 3-8.

As shown in Figure 3-8, the Win32 WriteFile function in KERNEL32.DLL calls the NtWriteFile function in NTDLL.DLL, which in turn executes the appropriate instruction to cause a system service trap, passing the system service number representing NtWriteFile. The system service dispatcher (function Ki-SystemService in NTOSKRNL.EXE) then calls the real NtWriteFile to process the I/O request. For Win32 USER and GDI functions, the system service dispatch calls functions in the loadable kernel-mode part of the Win32 subsystem, WIN32K.SYS.

![](images/page_125_image_5.webp)

## EXPERIMENT: Viewing System Service Activity

You can monitor system service activity by watching the System Calls/Sec performance counter in the System object. Run Performance Monitor, and in chart view, press Ctrl-I to add a counter to the chart; select the System object, select the System Calls/Sec counter, and then click the Add button to add the counter to the chart.

![](images/page_126_image_1.webp)

Figure 3-8
System service dispatching

## Object Manager

As mentioned in Chapter 2, Windows NT implements an object model to provide consistent and secure access to the varied internal services implemented in the executive. This section describes the Windows NT object manager, the executive component responsible for creating, deleting, protecting, and tracking objects. The object manager centralizes resource control operations that otherwise would be scattered throughout the operating system. It was designed to meet the goals listed on page 103.

![](images/page_127_image_1.webp)

## EXPERIMENT: Exploring the Object Manager

Throughout this section, you'll find experiments that show you how to peer into the object manager database. These experiments make use of the following tools, which you should become familiar with if you aren't already:

■ Object viewer (Platform SDK, in \MSSDK\BIN\WINNT\WINOBJ.EXE)

■ Open handles (Windows NT Resource Kit, in \NTRESKIT\OH.EXE) (This utility was added to the Windows NT Server Resource Kit Supplement Two. You won't find it in earlier editions of the Windows NT Server Resource Kit.)

■ Kernel debugger !handle and !object commands

The object viewer provides a way to traverse the namespace that the object manager maintains. (As I'll explain later, not all objects have names.) Try running this utility and examining the layout as shown here:

![](images/page_127_image_8.webp)

In the Windows NT Resource Kit tools help for OH, you'll find out that you must enable object tracking—an internal debugging feature in the executive—to run this utility. To enable object tracking, set one of the Windows NT global flags and reboot your system. (See page 135 for more on global flags.) If you run OH and the flag isn't on, the utility

will set the flag in the registry and tell you to reboot. Because this flag uses additional memory to track object usage information, you should disable it with the Gflags utility after you've experimented with OH and then reboot your system again.

An object viewer utility named Winobj is also available; you can find it at www.ntinternals.com. Although not shown in the examples that follow, Winobj displays more information about objects (such as the reference count, the number of open handles, security descriptors, and so forth) than the object viewer in the Platform SDK does.

The object manager was designed to meet these goals:

■ Provide a common, uniform mechanism for using system resources

\- Isolate object protection to one location in the operating system so that C2 security compliance can be achieved

■ Provide a mechanism to charge processes for their use of objects so that limits can be placed on the usage of system resources

■ Establish an object-naming scheme that can readily incorporate existing objects, such as the devices, files, and directories of a file system, or other independent collections of objects

■ Support the requirements of various operating system environments, such as the ability of a process to inherit resources from a parent process (needed by Win32 and POSIX) and the ability to create case-sensitive filenames (needed by POSIX)

■ Establish uniform rules for object retention (that is, keeping an object available until all processes have finished using it)

Internally, Windows NT has two kinds of objects: executive objects and kernel objects. Executive objects are objects implemented by various components of the executive (such as the process manager, memory manager, I/O subsystem, and so on). Kernel objects are a more primitive set of objects implemented by the Windows NT kernel. These objects are not visible to user-mode code but are created and used only within the executive. Kernel objects provide fundamental capabilities, such as synchronization, on which executive objects are built. Thus, many executive objects contain (encapsulate) one or more kernel objects, as shown in Figure 3-9.

![](images/page_129_image_1.webp)

Figure 3-9

Executive objects that contain kernel objects

Details about the structure of kernel objects and how they are used to implement synchronization are given later in this chapter. In the remainder of this section, we'll focus on how the object manager works and on the structure of executive objects, handles, and handle tables. And although I'll describe only briefly here how objects are involved in implementing Windows NT security access checking, I'll cover this topic thoroughly in Chapter 6.

## Executive Objects

Each Windows NT environment subsystem projects to its applications a different image of the operating system. The executive objects and object services are primitives that the environment subsystems use to construct their own versions of objects and other resources.

Executive objects are typically created either by an environment subsystem on behalf of a user application or by various components of the operating system as part of their normal operation. For example, to create a file, a Win32 application calls the Win32 CreateFile function, implemented in the Win32 subsystem DLL KERNEL32.DLL. After some validation and initialization, CreateFile in turn calls the native Windows NT service NtCreateFile to create an executive file object.

The set of objects an environment subsystem supplies to its applications might be larger or smaller than that the executive provides. The Win32 subsystem uses executive objects to export its own set of objects, many of which correspond directly to executive objects. For example, the Win32 mutexes and semaphores are directly based on executive objects (which are in turn based on corresponding kernel objects). In addition, the Win32 subsystem supplies named pipes and mailslots, resources that are based on executive file objects. Some subsystems, such as POSIX, don't support objects as objects at all. The POSIX subsystem uses executive objects and services as the basis for presenting POSIX-style processes, pipes, and other resources to its applications.

Table 3-1 lists the primary objects the executive provides and briefly describes what they represent. You can find further details on executive objects in the chapters that describe the related executive components (or in the case of executive objects directly exported to Win32, in the Win32 API reference documentation).

Table 3-1 Executive Objects

| Object Type | Represents |
| --- | --- |
| Object directory | A container object for other objects. The object directory is used to implement the hierarchical namespace within which other object types are stored. |
| Symbolic link | A mechanism for referring to an object name indirectly. |
| Process | The virtual address space and control information necessary for the execution of a set of thread objects. |
| Thread | An executable entity within a process. |
| Section | A region of shared memory (called a file mapping object in Win32). |
| File | An instance of an opened file or an I/O device. |
| Port | A mechanism to pass messages between processes. |
| Access token | The security profile (security ID, user rights, and so on) of a process or a thread. |
| Event | An object with a persistent state (signaled or not signaled) that can be used for synchronization or notification. |
| Semaphore | A counter that provides a resource gate by allowing some maximum number of threads to access the resources protected by the semaphore. |
| Mutant* | A synchronization mechanism used to serialize access to a resource. |
| Timer | A mechanism to notify a thread when a fixed period of time elapses. |

\* Externally in the Win32 API, mutants are called mutexes. References to mutexes from here on refer to the kernel mutant object.

(continued)

Table 3-1 continued

| Object Type | Represents |
| --- | --- |
| Queue | A method for threads to enqueue and dequeue notifications of the completion of I/O operations (called an I/O completion port in the Win32 API). |
| Key | A mechanism to refer to data in the registry. Although keys appear in the object manager namespace, they are managed by the registry, in a way similar to that in which file objects are managed. Zero or more key values are associated with a key object; key values contain data about the key. |
| Profile | A mechanism for measuring execution time for a process within an address range. |

## Object Structure

As shown in Figure 3-10, each object has an object header and an object body. The object manager controls the object header, and the owning executive components control the object bodies of the object types they create. In addition, each object header points to the list of processes that have the object open and a special object called the type object that contains information common to each instance of the object.

![](images/page_131_image_5.webp)

Figure 3-10

Structure of an object

## Object Headers

The object manager uses the data stored in an object's header to manage objects without regard to their type. Table 3-2 briefly describes the object header attributes.

Table 3-2 Standard Object Header Attributes

| Attribute | Purpose |
| --- | --- |
| Object name | Makes an object visible to other processes for sharing |
| Object directory | Provides a hierarchical structure in which to store object names |
| Security descriptor | Determines who can use the object and what they can do with it |
| Quota charges | Lists the resource charges levied against a process when it opens a handle to the object |
| Open handle count | Counts the number of times a handle has been opened to the object |
| Open handles list | List of the processes that have opened handles to the object |
| Object type | Points to a type object that contains attributes common to objects of this type |
| Reference count | Counts the number of times a kernel-mode component has referenced the address of the object |

In addition to an object header, each object has an object body whose format and contents are unique to its object type; all objects of the same type share the same object body format. By creating an object type and supplying services for it, an executive component can control the manipulation of data in all object bodies of that type.

The object manager provides a small set of generic services that operate on the attributes stored in an object's header and can be used on objects of any type (although some generic services don't make sense for certain objects): These generic services, some of which the Win32 subsystem makes available to Win32 applications, are listed in Table 3-3 on the following page.

Although these generic object services are supported for all object types, each object has its own create, open, and query services. For example, the I/O system implements a create file service for its file objects, and the process manager implements a create process service for its process objects. Although a single create object service could have been implemented, such a routine would have been quite complicated, because the set of parameters required to initialize a file object, for example, differs markedly from that required to initialize a process object. Also, the object manager would have incurred additional processing overhead each time a thread called an object service to determine the type of object the handle referred to and to call the appropriate version of the service. For these reasons and others, the create, open, and query services are implemented separately for each object type.

Table 3-3 Generic Object Services

| Service | Purpose |
| --- | --- |
| Close | Closes a handle to an object |
| Duplicate | Shares an object by duplicating a handle and giving it to another process |
| Query object | Gets information about an object's standard attributes |
| Query security | Gets an object's security descriptor |
| Set security | Changes the protection on an object |
| Wait for a single object | Synchronizes a thread's execution with one object |
| Wait for multiple objects | Synchronizes a thread's execution with multiple objects |

## Type Objects

Object headers contain data that is common to all objects but that can take on different values for each instance of an object. For example, each object has a unique name and can have a unique security descriptor. However, objects also contain some data that remains constant for all objects of a particular type. For example, you can select from a set of access rights specific to a type of object when you open a handle to objects of a particular type. The executive supplies terminate and suspend access (among others) for thread objects and read, write, append, and delete access (among others) for file objects. Another example of an object-type-specific attribute is synchronization, the ability of a thread to wait for objects of a particular type to be set to the signaled state, described shortly.

To conserve memory, the object manager stores these static, object-type-specific attributes once when creating a new object type. It uses an object of its own, a type object, to record this data. As Figure 3-11 illustrates, a type object also links together all objects of the same type, allowing the object manager to find and enumerate them, if necessary.

![](images/page_134_image_1.webp)

Figure 3-11 Process objects and the process type object

## EXPERIMENT: Viewing the Type Objects

You can see the list of type objects declared to the object manager with the Object Viewer utility in the Platform SDK. Run \MSSDK\BIN\WINNT\WINOBJ.EXE, and click on the \ObjectTypes directory, as shown here:

![](images/page_134_image_5.webp)

Type objects can't be manipulated from user mode because the object manager supplies no services for them. However, some of the attributes they define are visible through certain native services and through Win32 API routines. The attributes stored in the bodies of type objects are described in Table 3-4.

Table 3-4 Type Object Attributes

| Attribute | Purpose |
| --- | --- |
| Object type name | The name for objects of this type (“process,” “event,” “port,” and so on) |
| Pool type | Whether objects of this type should be allocated from paged or nonpaged memory |
| Default quota charges | Default paged and nonpaged pool values to charge to process quotas |
| Access types | The types of access a thread can request when opening a handle to an object of this type (“read,” “write,” “terminate,” “suspend,” and so on) |
| Generic access rights mapping | A mapping between the four generic access rights (read, write, execute, and all) to the type-specific access rights |
| Synchronization | Whether a thread can wait on objects of this type |
| Methods | One or more routines that the object manager calls automatically at certain points in an object’s lifetime |

Synchronization, one of the attributes visible to Win32 applications, refers to a thread's ability to synchronize its execution by waiting for an object to change from one state to another. A thread can synchronize with executive process, thread, file, event, semaphore, mutex, and timer objects. Section, port, access token, object directory, symbolic-link, profile, and key objects don't support synchronization.

## Object Methods

The last attribute in Table 3-4, methods, comprises a set of internal routines that are similar to C++ constructors and destructors, that is, routines that are automatically called when an object is created or destroyed. The object manager extends this idea by calling an object method in other situations as well, such as when someone opens or closes a handle to an object or when someone attempts to change the protection on an object. Some object types specify methods, whereas others don't, depending on how the object type is to be used.

When an executive component creates a new object type, it can register one or more methods with the object manager. Thereafter, the object manager calls the methods at well-defined points in the lifetime of objects of that type, usually when an object is created, deleted, or modified in some way. The methods that the object manager supports are listed in Table 3-5.

Table 3-5 Object Methods

| Method | When Method Is Called |
| --- | --- |
| Open | When an object handle is opened |
| Close | When an object handle is closed |
| Delete | Before the object manager deletes an object |
| Query name | When a thread requests the name of an object, such as a file, that exists in a secondary object domain |
| Parse | When the object manager is searching for an object name that exists in a secondary object domain |
| Security | When a process reads or changes the protection of an object, such as a file, that exists in a secondary object domain |

An example of the use of a close method occurs in the I/O system. The I/O manager registers a close method for the file object type, and the object manager calls the close method each time it closes a file object handle. This close method checks whether the process that is closing the file handle owns any outstanding locks on the file and, if so, removes them. Checking for file locks is not something that the object manager itself could or should do.

The object manager calls a delete method, if one is registered, before it deletes a temporary object from memory. The memory manager, for example, registers a delete method for the section object type that frees the physical pages being used by the section. It also verifies that any internal data structures the memory manager has allocated for a section are deleted before the section object is deleted. Once again, this is work the object manager can't do because it knows nothing about the internal workings of the memory manager. Delete methods for other types of objects perform similar functions.

The parse method (and similarly, the query name method) allows the object manager to relinquish control of finding an object to a secondary object manager if it finds an object that exists outside the object manager namespace. When the object manager looks up an object name, it suspends its search when it encounters an object in the path that has an associated parse method. The object manager calls the parse method, passing to it the remainder of the object name it is looking for.

For example, when a process opens a handle to the object named \Device-\Floppy0\docs\resume.doc, the object manager traverses its name tree until it reaches the device object named Floppy0. It sees that a parse method is associated with this object, and it calls the method, passing to it the rest of the object name it was searching for—in this case, the string \docs\resume.doc. The parse method for device objects is an I/O routine. The routine takes the name string and passes it to the appropriate file system, which finds the file on the disk and opens it.

The security method, which is used by the I/O system, is similar to the parse method. It is called whenever a thread tries to change the security information protecting a file. This information is different for files than for other objects because security information is stored in the file itself rather than in memory. The I/O system, therefore, must be called in order to find the security information and change it.

## Object Handles and the Process Handle Table

When a process creates or opens an object by name, it receives a handle that represents its access to the object. Referring to an object by its handle is faster than using its name because the object manager can skip the name lookup and find the object directly. Processes can also acquire handles to objects by inheriting handles at process creation time (if the creator specifies the inherit handle flag on the CreateProcess call and the handle was marked as inheritable, either at the time it was created or afterwards by using the Win32 SetHandleInformation function) or by receiving a duplicated handle from another process. (See the Win32 DuplicateHandle function.)

All user-mode processes must own a handle to an object before their threads can use the object. Using handles to manipulate system resources is not a new idea. C and Pascal (and other language) run-time libraries, for example, return handles to opened files. Handles serve as indirect pointers to system resources; this indirection keeps application programs from fiddling directly with system data structures.

NOTE Executive components and device drivers can access objects directly, since they are running in kernel mode and therefore have access to the object structures in system memory. However, they must declare their usage of the object by incrementing either the open handle count or the reference count so that the object will not be deallocated while it's still being used. (See the description of object retention later in this section.)

Object handles provide additional benefits. First, except for what they refer to, there is no difference between a file handle, an event handle, and a process handle. This similarity provides a consistent interface to reference objects, regardless of their type. Second, the object manager has the exclusive right to create handles and to locate an object that a handle refers to. This means that the object manager can scrutinize every user-mode action that affects an object to see whether the security profile of the caller allows the operation requested on the object in question.

![](images/page_138_image_2.webp)

## EXPERIMENT: Viewing Open Handles with OH

As shown in the following example, the OH tool in the Windows NT Server Resource Kit (supplement 2 or later) can display the handles open by any or all processes. (Remember that OH requires enabling an internal option to track object information.)

```txt
C:\>oh /?
Usage: OH [-p n] [-t typeName] [-a] [name]
where: -p n -
  displays only open handles for process with ClientId of n
      -t typeName -
  displays only open object names of specified type.
      -a includes objects with no name.
      name - displays only handles that contain the specified name.

C:\>oh -a
  2 System          Process       0004
  2 System          Key           0008 \REGISTRY
  2 System          Key           000c
    \REGISTRY\Machine\Hardware\Description\System\PCMCIA PCCARDs
  2 System          File        0010 \WINNT\system32\config\system
  2 System          Port         0014 \SeRmCommandPort
  2 System          Key           0018 \REGISTRY\Machine\System\Setup
  2 System          Directory     001c \Device\Harddisk0
  2 System          Thread       0020
```

The display above shows the first eight open handles in the System process. The process ID appears first, followed by the process image name (except that the System process, as explained in Chapter 1, doesn't have an image), object type, handle value, and object name. Because we specified the -a flag, handles to objects that don't have names (handle numbers 0x4, 0x1c, and 0x20) are included.

An object handle is an index into a process-specific handle table, pointed to by the executive process (EPROCESS) block (described in Chapter 4). The first handle index is 4, the second 8, and so on. A process's handle table contains pointers to all the objects that the process has opened a handle to. It consists of a fixed header and a variable size portion. The variable size part is an array of handle table entries, each describing one open handle. If a process opens more handles than can fit in the variable portion, the system allocates a new, larger array and copies the old array into the new one.

Windows NT 5.0▶ NOTE In Windows NT 5.0, the handle table is implemented as a three-level tree that can expand without requiring the recopying of the existing handle table.

As shown in Figure 3-12, each handle entry consists of a structure with two 32-bit members. The first 32-bit member contains both a pointer to the object header and three flags. (Because object headers are always 32-bit aligned, the low-order 3 bits of this field are free for use as flags.) The second member is the granted access mask for that object. (Access masks are described in Chapter 6.)

![](images/page_139_image_4.webp)

Figure 3-12 Structure of a handle table entry

The first flag is the inheritance designation—that is, whether processes created by this process will get a copy of the handle in their handle tables. As already noted, handle inheritance can be specified on handle creation or later with the SetHandleInformation function. The second flag indicates whether the caller is allowed to close this handle. (This flag can also be specified with the Win32 SetHandleInformation function.) The third flag indicates whether closing the object should generate an audit message. (This flag is not exposed to Win32—it is used internally by the object manager.)

![](images/page_140_image_1.webp)

## EXPERIMENT: Viewing the Handle Table with the Kernel Debugger

The !handle command in the kernel debugger takes three arguments:

```txt
!handle <handle index> <flags> <processid>
```

The handle index identifies the handle entry in the handle table. (Zero means display all handles.) The first handle is index 4, the second 8, and so on. For example, typing !handle 4 will show the first handle for the current process.

The flags you can specify are a bitmask, where bit 0 means display only the information in the handle entry, bit 1 means display free handles (not just used handles), and bit 2 means displays information about the object that the handle refers to. The following command displays full details about the handle table for process ID 0xaa:

```txt
> !handle 0 7 aa
processor number 0
Searching for Process with Cid == aa
PROCESS 8053f670 Cid: 00aa Peb: 7ffdf000 ParentCid: 005b
DirBase: 01549000_tableTable: 80699a88 TableSize: 30.
Image: CMD.EXE

Handle Table at 80699a88 with 30. Entries at elab3410 -
FIFO Order
0004: Object: e19be540 GrantedAccess: 000f001f
Object: e19be540 Type: (80691bc0) Section
ObjectHeader: e19be528
HandleCount: 1 PointerCount: 1

0008: Object: 80570310 GrantedAccess: 00100003
Object: 80570310 Type: (80694160) Event
ObjectHeader: 805702f8
HandleCount: 1 PointerCount: 1
```

## Object Security

When you open a file, you must specify whether you intend to read or to write. If you try to write to a file that is opened for read access, you get an error. Likewise, in the executive, when a process creates an object or opens a handle to an existing object, the process must specify a set of desired access rights—that is, what it wants to do with the object. It can request either a set of standard access rights (such as read, write, and execute) that apply to all object types or specific access rights that vary depending on the object type. For example, the process can request delete access or append access to a file object. Similarly, it might require the ability to suspend or terminate a thread object.

When a process opens a handle to an object, the object manager calls the security reference monitor, the kernel-mode portion of the security system, sending it the process's set of desired access rights. The security reference monitor checks whether the object's security descriptor permits the type of access the process is requesting. If so, the reference monitor returns a set of granted access rights that the process is allowed, and the object manager stores them in the object handle it creates. How the security system determines who gets access to which objects is explored in Chapter 6.

Thereafter, whenever the process's threads use the handle, the object manager can quickly check whether the set of granted access rights stored in the handle corresponds to the usage implied by the object service the threads have called. For example, if the caller asked for read access to a section object but then calls a service to write to it, the service fails.

## Object Retention

Because all user-mode processes that access an object must first open a handle to it, the object manager can easily track how many of these processes, and even which ones, are using an object. Tracking these handles represents one part in implementing object retention—that is, retaining temporary objects only as long as they are in use and then deleting them.

The object manager implements object retention in two phases. The first phase is called name retention, and it is controlled by the number of open handles that exist to an object. Every time a process opens a handle to an object, the object manager increments the open handle counter in the object's header. As processes finish using the object and close their handles to it, the object manager decrements the open handle counter. When the counter drops to zero, the object manager deletes the object's name from its global namespace. This deletion prevents new processes from opening a handle to the object.

The second phase of object retention is to stop retaining objects (that is, to delete them) when they are no longer in use. Because operating system code usually accesses objects by using pointers instead of handles, the object manager must also record how many object pointers it has dispensed to operating system processes. It increments a reference count for an object each time it gives out a pointer to the object; when kernel-mode components finish using the pointer, they call the object manager to decrement the object's reference count. (For further details on object retention, see the DDK documentation on the functions ObReferenceObjectByPointer and ObDereferenceObject.)

Figure 3-13 illustrates two event objects that are in use. Process A has the first event open. Process B has both events open. In addition, the first event is being referenced by some kernel-mode structure; thus the reference count is 1. So even if process A and B closed their handles to the first event object, it would remain because its reference count is 1. However, when process B closes its handle to the second event object, the object would be deallocated.

![](images/page_142_image_2.webp)

Figure 3-13

Handles and reference counts

So even after an object's open handle counter reaches 0, the object's reference count might remain positive, indicating that the operating system is still using the object. Ultimately, the reference count also drops to 0. When this happens, the object manager deletes the object from memory.

Because of the way object retention works, an application can ensure that an object and its name remain in memory simply by keeping a handle open to the object. Programmers who write applications that contain two or more cooperating processes need not be concerned that one process might delete an object before the other process has finished using it. In addition, closing an application's object handles will not cause an object to be deleted if the operating system is still using it. For example, one process might create a second process to execute a program in the background; it then immediately closes its handle to the process. Because the operating system needs the second process to run the program, it maintains a reference to its process object. Only when the background program finishes executing does the object manager decrement the second process's reference count and then delete it.

## Resource Accounting

Resource accounting, like object retention, is closely related to the use of object handles. A positive open handle count indicates that some process is using that resource. It also indicates that some process is being charged for the memory the object occupies. When an object's handle count drops to 0, the process that was using the object should no longer be charged for it.

Many operating systems use a quota system to limit processes' access to system resources. However, the types of quotas imposed on processes are sometimes diverse and complicated, and the code to track the quotas is spread throughout the operating system. For example, in some operating systems, an I/O component might record and limit the number of files a process can open, whereas a memory component might impose a limit on the amount of memory a process's threads can allocate. A process component might limit a user to some maximum number of new processes he or she can create or a maximum number of threads within a process. Each of these limits is tracked and enforced in different parts of the operating system.

In contrast, the Windows NT object manager provides a central facility for resource accounting. Each object header contains an attribute called quota charges that records how much the object manager subtracts from a process's allotted paged and/or nonpaged pool quota when a thread in the process opens a handle to the object.

## Windows NT 5.0

NOTE · Windows NT 5.0 adds significant new capabilities in the areas of quotas. A new object, called a job, will allow the grouping of processes together that then share a set of quotas. These quotas will include per-process and per-job user-mode CPU time, minimum and maximum working set size, and number of active processes. It will also allow limiting access to windows outside the job and the clipboard as well as security characteristics. For more information on how quotas will change in Windows NT 5.0, see Chapter 10.

Each process on Windows NT points to a quota structure that records the limits and current values for nonpaged pool, paged pool, and page file usage. However, all the processes in your interactive session share the same quota block (there is no documented way to create processes with their own quota blocks), and system processes, such as services, have no quota limits.

The quotas start at 512 KB for paged pool and 64 KB for nonpaged pool. The limits are “soft,” however, in that the system attempts to increase process quotas automatically when they are exceeded. If opening an object will exceed the paged or nonpaged quota, the memory manager is called to see whether the quotas can be increased. The memory manager makes this decision on the basis of the amount of memory remaining in the system pools. If it determines that the quota can’t be increased, the open request to the object fails with a “quota exceeded” error. But on most systems, quotas continue to grow as needed.

![](images/page_144_image_3.webp)

## EXPERIMENT: Viewing Process Quotas

You can view the paged pool, nonpaged pool, and page file current usage, peak usage, and quota (limit) for a process with the Windows NT Resource Kit Process Explode utility, PVIEW.EXE. (Performance Monitor displays only the usage information, not the quotas.) In the following example, the process selected has a peak paged pool usage of 1536 KB, current usage of 1332 KB, and a quota of 1836 KB:

![](images/page_144_image_6.webp)

## Object Names

An important consideration in creating a multitude of objects is devising a successful system for keeping track of them. The object manager requires the following to help you do so:

■ A way to distinguish one object from another

■ A method for finding and retrieving a particular object

The first requirement is served by allowing names to be assigned to objects. This is an extension of what most operating systems provide—the ability to name selected resources, files, pipes, or a block of shared memory, for example. The executive, in contrast, allows any resource represented by an object to have a name. The second requirement, finding and retrieving an object, is also satisfied by object names. If the object manager stores objects by name, it can find an object by looking up its name.

Object names also satisfy a third requirement, allowing processes to share objects. The executive's object namespace is a global one, visible to all processes in the system. One process can create an object and place its name in the global namespace, and a second process can open a handle to the object by specifying the object's name. If an object is not meant to be shared in this way, its creator doesn't need to give it a name.

To increase efficiency, the object manager doesn't look up an object's name each time someone uses the object. Instead, it looks up a name under only two circumstances. The first is when a process creates a named object: the object manager looks up the name to verify that it doesn't already exist before storing the new name in the global namespace. The second is when a process opens a handle to a named object: the object manager looks up the name, finds the object, and then returns an object handle to the caller; thereafter, the caller uses the handle to refer to the object. When looking up a name, the object manager allows the caller to select either a case-sensitive or a case-insensitive search, a feature that supports POSIX and other environments that use case-sensitive filenames.

Where the names of objects are stored depends on the object type. Table 3-6 lists the standard object directories found on all Windows NT systems and what types of objects have their names stored there. Of the directories listed, only \BaseNamedObjects and \?? are visible to user programs.

Table 3-6 Standard Object Directories

| Directory | Types of Object Names Stored |
| --- | --- |
| \\?? | MS-DOS device names (\\DosDevices is a symbolic link to this directory.) |
| \\BaseNamedObjects | Mutexes, events, semaphores, waitable timers, and section objects |
| \\device | Device objects |
| \\driver | Driver objects |
| \\FileSystem | File system driver objects and file system recognizer device objects |
| \\KnownDlls | Section names and path for known DLLs (DLLs mapped by the system at startup time) |
| \\nls | Section names for mapped national language support tables |
| \\ObjectTypes | Names of types of objects |
| \\RPC Control | Port objects used by remote procedure calls (RPCs) |
| \\security | Names of objects specific to the security subsystem |
| \\windows | Win32 subsystem ports and window stations |

Because the base kernel objects such as mutexes, events, semaphores, waitable timers, and sections have their names stored in a single object directory, no two of these objects can have the same name, even if they are of a different type. This restriction emphasizes the need to choose names carefully so that they don't collide with other names (for example, prefix names with your company and product name).

Object names are global to a single computer (or to all processors on a multiprocessor computer), but they're not visible across a network. The object manager does, however, supply a hook—called a parse method—for accessing named objects that exist on other computers. For example, the I/O manager, which supplies file object services, extends the functions of the object manager to remote files. When asked to open a remote file object, the object manager calls a parse method, which allows the I/O manager to intercept the request and deliver it to a network redirector, a driver that accesses files across the network. Server code on the remote Windows system calls the object manager and the I/O manager on that system to find the file object and return the information back across the network.

![](images/page_147_image_1.webp)

## EXPERIMENT: Looking at the Base Named Objects

You can see the list of base objects that have names with the Object Viewer utility in the Platform SDK. Run\MSSDK\BIN\WINNT\WIN-OBJ.EXE, and click on \BaseNamedObjects, as shown here:

![](images/page_147_image_4.webp)

The named objects are shown on the right. The icons indicate the object type. (Waitable timers aren't shown.)

■ Mutexes are indicated with a strange-looking bug, because, as I explained earlier, the kernel object that implements mutexes is called a mutant. (I'll leave it up to your imagination to decide whether or not this bug resembles a mutant.)

■ Sections (Win32 file mapping objects) are shown as a section (slice) of a pie.

■ Events don't have an icon—the word “event” is spelled out (but broken into two lines).

■ Semaphores are indicated with an icon that resembles a train signal or semaphore.

Object directories The object directory object is the object manager's means for supporting this hierarchical naming structure. This object is analogous to a file system directory and contains the names of other objects, possibly even other object directories. The object directory object maintains enough information to translate these object names into pointers to the objects themselves. The object manager uses the pointers to construct the object handles that it returns to user-mode callers. Both kernel-mode code and user-mode code (such as subsystems) can create object directories in which to store objects. For example, the I/O manager creates an object directory named \Device, which contains the names of objects representing I/O devices.

Symbolic links In certain file systems (on some UNIX systems, for example), a symbolic link lets a user create a filename or a directory name that, when used, is translated by the operating system into a different file or directory name. Using a symbolic link is a simple method for allowing users to indirectly share a file or the contents of a directory, creating a cross-link between different directories in the ordinarily hierarchical directory structure.

The object manager implements an object called a symbolic link object, which performs a similar function for object names in its object namespace. A symbolic link can occur anywhere within an object name string. When a caller refers to a symbolic link object's name, the object manager traverses its object namespace until it reaches the symbolic link object. It looks inside the symbolic link and finds a string that it substitutes for the symbolic link name. It then restarts its name lookup.

One place in which the executive uses symbolic link objects is in translating MS-DOS-style device names into Windows NT internal device names. In MS-DOS, a user refers to floppy and hard disk drives using the names A:, B:, C:, and so on. Moreover, the user can add pseudo drive names with the subst (substitute) command or by mapping a drive letter to a network share. Once they are created, these drive names must be visible to all processes on the system.

The Win32 subsystem makes drive letters protected, global data by placing them in the object manager namespace under the \?? object directory. (Prior to Windows NT 4.0, this directory was named \DosDevices; it was renamed \?? for performance reasons, since that name places it first alphabetically.) When the user or an application creates a new drive letter, the Win32 subsystem adds another object under the \?? object directory.

## Synchronization

The concept of mutual exclusion is a crucial one in operating systems development. It refers to the guarantee that one, and only one, thread can access a particular resource at a time. Mutual exclusion is necessary when a resource doesn't lend itself to shared access or when sharing would result in an unpredictable outcome. For example, if two threads copy a file to a printer port at the same time, their output could be interspersed. Similarly, if one thread reads a memory location while another one writes to it, the first thread will receive unpredictable data. In general, writable resources can't be shared without restrictions, whereas resources that aren't subject to modification can be shared. Figure 3-14 illustrates what happens when two threads running on different processors both write data to a circular queue.

Because the second thread got the value of the queue tail pointer before the first thread had updated it, the second thread inserted its data into the same location that the first thread had used, overwriting data and leaving one queue location empty. Even though this figure illustrates what could happen on a multiprocessor system, the same error could occur on a single-processor system if the operating system were to perform a context switch to the second thread before the first thread updated the queue tail pointer.

Sections of code that access a nonshareable resource are called critical sections. To ensure correct code, only one thread at a time can execute in a critical section. While one thread is writing to a file, updating a database, or modifying a shared variable, no other thread can be allowed to access the same resource. The code shown in Figure 3-14 is a critical section that incorrectly accesses a shared data structure without mutual exclusion.

The issue of mutual exclusion, although important for all operating systems, is especially important (and intricate) for a tightly coupled, symmetric multiprocessing (SMP) operating system such as Windows NT, in which the same system code runs simultaneously on more than one processor, sharing certain data structures stored in global memory. In Windows NT, it is the kernel's job to provide mechanisms that system code can use to prevent two threads from modifying the same structure at the same time. The kernel provides mutual-exclusion primitives that it and the rest of the executive use to synchronize their access to global data structures.

![](images/page_149_image_5.webp)

Figure 3-14

Incorrect sharing of memory

In the following sections, you'll find out how the kernel uses mutual exclusion to protect its global data structures and what mutual-exclusion and synchronization mechanisms the kernel provides to the executive that it, in turn, provides to user mode.

## Kernel Synchronization

At various stages during its execution, the kernel must guarantee that one, and only one, processor at a time is executing within a critical section. Kernel critical sections are the code segments that modify a global data structure such as the kernel's dispatcher database or its DPC queue. The operating system can't function correctly unless the kernel can guarantee that threads access these data structures in a mutually exclusive manner.

The biggest area for concern is interrupts. For example, the kernel might be updating a global data structure when an interrupt occurs whose interrupt-handling routine also modifies the structure. Simple single-processor operating systems sometimes prevent such a scenario by disabling all interrupts each time they access global data, but the Windows NT kernel has a more sophisticated solution. Before using a global resource, the kernel temporarily masks those interrupts whose interrupt handlers also use the resource. It does so by raising the processor's IRQL to the highest level used by any potential interrupt source that accesses the global data. For example, an interrupt at dispatch/DPC level causes the dispatcher, which uses the dispatcher database, to run. Therefore, any other part of the kernel that uses the dispatcher database raises the IRQL to dispatch/DPC level, masking dispatch/DPC-level interrupts before using the dispatcher database.

This strategy is fine for a single-processor system, but it's inadequate for a multiprocessor configuration. Raising the IRQL on one processor doesn't prevent an interrupt from occurring on another processor. The kernel also needs to guarantee mutually exclusive access across several processors.

The mechanism the kernel uses to achieve multiprocessor mutual exclusion is called a spinlock. A spinlock is a locking mechanism associated with a global data structure, such as the DPC queue shown in Figure 3-15.

![](images/page_151_image_1.webp)

![](images/page_151_image_2.webp)

Critical section

Figure 3-15

Using a spinlock

Before entering either critical section shown in the figure, the kernel must acquire the spinlock associated with the protected DPC queue. If the spinlock isn't free, the kernel keeps trying to acquire the lock until it succeeds. The spinlock gets its name from the fact that the kernel (and thus, the processor) is held in limbo, "spinning," until it gets the lock.

Spinlocks, like the data structures they protect, reside in global memory. The code to acquire and release a spinlock is written in assembly language for speed and to exploit whatever locking mechanism the underlying processor architecture provides. (For example, on Intel processors, Windows NT uses an instruction that exists only on 486 processors or better; this is one of the reasons that Windows NT doesn't run on Intel 386 platforms anymore.) On many architectures, spinlocks are implemented with a hardware-supported test-and-set operation, which tests the value of a lock variable and acquires the lock in one atomic instruction. Testing and acquiring the lock in one instruction prevents a second thread from grabbing the lock between the time when the first thread tests the variable and the time when it acquires the lock.

When a thread is trying to acquire a spinlock, all other activity ceases on that processor. Therefore, a thread that holds a spinlock is never preempted but is allowed to continue executing so that it will release the lock quickly. The kernel uses spinlocks with great care, minimizing the number of instructions it executes while it holds a spinlock.

The kernel makes spinlocks available to other parts of the executive through a set of kernel functions. Device drivers, for example, require spinlocks in order to guarantee that device registers and other global data structures are accessed by only one part of a device driver (and from only one processor) at a time. Spinlocks are not for use by user programs—user programs should use the objects described in the next section.

## Executive Synchronization

Executive software outside the kernel also needs to synchronize access to global data structures in a multiprocessor environment. For example, the memory manager has only one page frame database, which it accesses as a global data structure, and device drivers need to ensure that they can gain exclusive access to their devices. By calling kernel functions, the executive can create a spinlock, acquire it, and release it.

Spinlocks only partially fill the executive's needs for synchronization mechanisms, however. Because waiting on a spinlock literally stalls a processor, spinlocks can be used only under the following strictly limited circumstances:

\- The protected resource must be accessed quickly and without complicated interactions with other code.

The critical section code can't be paged out of memory, can't make references to pageable data, can't call external procedures (including system services), and can't generate interrupts or exceptions.

These restrictions are confining and can't be met under all circumstances. Furthermore, the executive needs to perform other types of synchronization in addition to mutual exclusion, and it must also provide synchronization mechanisms to user mode.

The kernel furnishes additional synchronization mechanisms to the executive in the form of kernel objects, known collectively as dispatcher objects. The user-visible synchronization objects acquire their synchronization capabilities from kernel dispatcher objects. Each user-visible object that supports synchronization encapsulates at least one kernel dispatcher object. The executive's synchronization semantics are visible to Win32 programmers through the WaitForSingleObject and WaitForMultipleObjects functions, which the Win32 subsystem implements by calling analogous system services supplied by the object manager. A thread in a Win32 application can synchronize with a Win32 process, thread, event, semaphore, mutex, waitable timer, I/O completion port, or file object.

One other type of executive synchronization object worth noting is called executive resources. Executive resources provide both exclusive access (like a mutex) as well as shared read access (multiple readers sharing read-only access to a structure). However, they're available only to kernel-mode code and thus are not accessible from the Win32 API. Resources are not dispatcher objects, but rather data structures allocated directly from nonpaged pool that have their own specialized services to initialize, lock, release, query, and wait on them. The executive resource structure is defined in NTDDK.H, and the executive support routines are documented in the DDK reference documentation.

The remaining subsections describe the implementation details of waiting on dispatcher objects.

## Waiting on Dispatcher Objects

A thread can synchronize with a dispatcher object by waiting on the object's handle. Doing so causes the kernel to suspend the thread and change its dispatcher state from running to waiting, as shown in Figure 3-16. The kernel removes the thread from the dispatcher ready queue and no longer considers it for execution.

![](images/page_153_image_5.webp)

Figure 3-16 Waiting on a dispatcher object

At any given moment, a synchronization object is in one of two states: either the signaled state or the nonsignaled state. A thread can't resume its execution until the kernel changes its dispatcher state from waiting to ready. This change occurs when the dispatcher object whose handle the thread is waiting on also undergoes a state change, from the nonsignaled state to the signaled state (when a thread sets an event object, for example). To synchronize with an object, a thread calls one of the wait system services supplied by the object manager, passing a handle to the object it wants to synchronize with. The thread can wait on one or several objects and can also specify that its wait should be canceled if it hasn't ended within a certain amount of time. Whenever the kernel sets an object to the signaled state, it checks to see whether any threads are waiting on the object. If they are, the kernel releases one or more of the threads from their waiting state so that they can continue executing.

The following example of setting an event illustrates how synchronization interacts with thread dispatching:

1. A user-mode thread waits on an event object's handle.

2. The kernel changes the thread's scheduling state from ready to waiting and then adds the thread to a list of threads waiting for the event.

3. Another thread sets the event.

4. The kernel marches down the list of threads waiting on the event. If a thread's conditions for waiting are satisfied,\* the kernel changes the thread's state from waiting to ready. If it is a variable-priority thread, the kernel might also boost its execution priority.

5. Because a new thread has become ready to execute, the dispatcher reschedules. If it finds a running thread with a priority lower than that of the newly ready thread, it preempts the lower-priority thread and issues a software interrupt to initiate a context switch to the higher-priority thread.

6. If no processor can be preempted, the dispatcher places the ready thread in the dispatcher ready queue to be scheduled later.

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">\* Some threads might be waiting for more than one object, so they continue waiting.</span></small>

## What Signals an Object

The signaled state is defined differently for different objects. A thread object is in the nonsignaled state during its lifetime and is set to the signaled state by the kernel when the thread terminates. Similarly, the kernel sets a process object to the signaled state when the process's last thread terminates. In contrast, the timer object, like an alarm, is set to "go off" at a certain time. When its time expires, the kernel sets the timer object to the signaled state.

When choosing a synchronization mechanism, a program must take into account the rules governing the behavior of different synchronization objects. Whether a thread's wait ends when an object is set to the signaled state varies with the type of object the thread is waiting on, as Table 3-7 illustrates.

Table 3-7 Definitions of the Signaled State

| Object Type | Set to Signaled State When | Effect on Waiting Threads |
| --- | --- | --- |
| Process | Last thread terminates | All released |
| Thread | Thread terminates | All released |
| File | I/O operation completes | All released |
| Event (notification type) | Thread sets the event | All released |
| Event (synchronization type) | Thread sets the event | One thread released; event object reset |
| Semaphore | Semaphore count drops to 0 | All released |
| Timer | Set time arrives or time interval expires | All released |
| Mutex | Thread releases the mutex | One thread released |

When an object is set to the signaled state, waiting threads are generally released from their wait states immediately. Some of the kernel dispatcher objects and the system events that induce their state changes are shown in Figure 3-17.

For example, a notification event object (called a manual reset event in the Win32 API) is used to announce the occurrence of some event. When the event object is set to the signaled state, all threads waiting on the event are released. The exception is any thread that is waiting on more than one object at a time; such a thread might be required to continue waiting until additional objects reach the signaled state.

![](images/page_156_image_1.webp)

Figure 3-17

Selected kernel dispatcher objects

In contrast to an event object, a mutex object has ownership associated with it. It is used to gain mutually exclusive access to a resource, and only one thread at a time can hold the mutex. When the mutex object becomes free, the kernel sets it to the signaled state and then selects one waiting thread to execute. The thread selected by the kernel acquires the mutex object, and all other threads continue waiting.

This brief discussion was not meant to enumerate all the reasons and applications for using the various executive objects, but rather to list their basic functionality and synchronization behavior. For information on how to put these objects to use in Win32 programs, see the Win32 reference documentation on synchronization objects or Richter's Advanced Windows.

## Data Structures

Two data structures are key to tracking who is waiting on what: dispatcher headers and wait blocks. Both of these structures are publicly defined in the DDK include file ntddk.h. The definitions are reproduced here for convenience:

```c
typedef struct _DISPATCHER_HEADER {
    UCHAR Type;
    UCHAR Absolute;
    UCHAR Size;
    UCHAR Inserted;
    LONG SignalState;
    LIST_ENTRY WaitListHead;
} DISPATCHER_HEADER;

typedef struct _KWAIT_BLOCK {
    LIST_ENTRY WaitListEntry;
    struct _KTHREAD *RESTRICTED_POINTER Thread;
    PVOID Object;
    struct _KWAIT_BLOCK *RESTRICTED_POINTER NextWaitBlock;
    USHORT WaitKey;
    USHORT WaitType;
} KWAIT_BLOCK, *PKWAIT_BLOCK, *RESTRICTED_POINTER PRKWAIT_BLOCK
```

The dispatcher header contains the object type, signaled state, and a list of the threads waiting on that object. The wait block represents a thread waiting on an object. Each thread that is in a wait state has a list of the wait blocks that represent the object(s) the thread is waiting on. Each dispatcher object has a list of the wait blocks that represent which threads are waiting on the object. This list is kept so that when a dispatcher object is signaled, the kernel can quickly determine who is waiting on that object. The wait block has a pointer to the object being waited on, a pointer to the thread waiting on the object, and a pointer to the next wait block (if the thread is waiting on more than one object). It also records the type of wait (any or all) as well as the position of that entry in the array of handles passed by the thread on the WaitForMultipleObjects call (zero if the thread was waiting on only one object).

Figure 3-18 shows the relationship of dispatcher objects to wait blocks to threads. In this example, thread 1 is waiting on object B, and thread 2 is waiting on objects A and B. If object A is signaled, the kernel will see that because thread 2 is also waiting on another object, it can't be readied for execution. On the other hand, if object B is signaled, the kernel can ready thread 1 for execution right away since it isn't waiting on any other objects.

Thread objects

![](images/page_158_image_4.webp)

Figure 3-18

Wait data structures

![](images/page_159_image_1.webp)

## EXPERIMENT: Looking at Wait Queues

```txt
EXPERIMENT: Looking at Wait Queues
Although many process viewer utilities indicate whether a thread is in a wait state (and if so, what kind of wait), you can see the list of objects a thread is waiting on only with the kernel debugger !thread command. For example, the following excerpt from the output of a !process command shows that the thread is waiting on an event object:
> !process
:
:
THREAD 80618030 Cid 97.7f Teb: 7ffde000 Win32Thread: e199cea8 WAIT: (WrUserRequest) UserMode Non-Alertable
805b4ab0 SynchronizationEvent
Although the kernel debugger doesn't have a command for formatting the contents of a dispatcher header, we know the layout (described on page 132), so we can interpret its contents manually:
> dd 805b4ab0
0x805B4AB0 00040001 00000000 8061809c 8061809c ....a...a.
From this, we can ascertain that no other threads are waiting on this event object, because the wait list head forward and backward pointers (the third and fourth 32-bit values) point to the same location (a single wait block). Dumping the wait block (at address 0x8061809c) yields the following:
> dd 8061809c
0x8061809C 805b4ab8 805b4ab8 80618030 805b4ab0 .J[..J[..0.a..J[.
0x806180AC 8061809c 00010000 00000000 00000000 ..a............
The first two 32-bit values point to the list head of the wait blocks in the dispatcher header. The third 32-bit value is the pointer to the thread object. The fourth value points to the dispatcher object itself. The fifth value (0x8061809c) is the pointer to the next wait block. From this, we can conclude that the thread is not waiting on any other objects, since the next wait block field points to the wait block itself.
```

## Windows NT Global Flags

Windows NT has a set of flags stored in a systemwide global variable named NtGlobalFlag that enable various internal debugging, tracing, and validation support in the operating system. The system variable NtGlobalFlag is initialized from the registry key HKLM\System\CurrentControlSet\Control\Session Manager\GlobalFlag at system boot time. By default, this registry value is 0, so it's likely that on your systems, you're not using any global flags. In addition, each image has a set of global flags that also turns on internal tracing and validation code (though the bit layout of these flags is entirely different than the systemwide global flags). Although the use of these flags is not documented or supported for customer use, they can be a useful tool for exploring the internal operation of Windows NT.

Fortunately, the Windows NT Resource Kit (supplement 2 or later) contains a utility named GFLAGS.EXE that allows you to view and change the system global flags (either in the registry or in the running system) as well as image global flags. Gflags has both a command-line and a GUI interface. To see the command-line flags, type GFLAGS/?. If you run the utility without any switches, the dialog box shown in Figure 3-19 is displayed.

![](images/page_160_image_4.webp)

Figure 3-19

Setting system debugging options with Gflags

You can toggle between the settings in the registry (by clicking System Registry) and the current value of the variable in system memory (by clicking Kernel Mode). You must press the Apply button to make the changes. (You'll exit if you press the Okay button.) Although you can change flag settings on the running system, most flags require a reboot to take effect, and there is no documentation on which do and which don't require rebooting. So when in doubt, reboot after changing a global flag.

The Image File Options choice requires that you fill in the filename of a valid executable image. This option is used to change another set of global flags that apply to an individual image (rather than to the whole system). In Figure 3-20, notice that the flags are different than the operating system ones shown in Figure 3-19.

![](images/page_161_image_3.webp)

Figure 3-20

Setting image global flags with Gflags

![](images/page_162_image_1.webp)

## EXPERIMENT: Enabling Image Loader Tracing

To see an example of the detailed tracing information you can obtain by setting global flags, try running GFLAGS on a system booted with the kernel debugger that is connected to a host system running KD or WINDBG.

As an example, try enabling the Show Loader Snaps flag. To do this, select Kernel Mode, click the Show Loader Snaps check box, and click the Apply button. Then run an image on this machine, and in the kernel debugger you'll see volumes of output like the following:

```python
LDR: PID: 0xb8 started - 'notepad'
LDR: NEW PROCESS
    Image Path: C:\WINNT\system32\notepad.exe (notepad.exe)
    Current Directory: C:\ddk\bin
    Search Path: C:\WINNT\System32;C:\WINNT\system;C:\WINNT
LDR: notepad.exe bound to comdlg32.dll
LDR: ntdll.dll used by comdlg32.dll
LDR: Snapping imports for comdlg32.dll from ntdll.dll
:
LDR: KERNEL32.dll loaded. - Calling init routine at 77f01000
LDR: RPCRT4.dll loaded. - Calling init routine at 77e1b6d5
LDR: ADVAPI32.dll loaded. - Calling init routine at 77dc1000
LDR: USER32.dll loaded. - Calling init routine at 77e78037
```

## Local Procedure Calls (LPCs)

A local procedure call (LPC) is an interprocess communication facility for high-speed message passing. It is not available through the Win32 API; it is an internal mechanism available only to Windows NT operating system components. Here are some examples of where LPCs are used:

■ Remote procedure calls use LPCs to communicate between processes on the same system.

A few Win32 APIs result in sending messages to the Win32 subsystem process.

■ WinLogon uses LPC to communicate with the local security authentication server process, LSASS.

The security reference monitor (an executive component explained in Chapter 6) uses LPC to communicate with the LSASS process.

![](images/page_163_image_1.webp)

## EXPERIMENT: Viewing LPC Port Objects

You can see named LPC port objects with the Object Viewer utility in the Platform SDK. Run \mssdk\bin\winobj, and select the root directory. A plug icon identifies the port objects, as shown here:

![](images/page_163_image_4.webp)

To see the LPC port objects used by RPC, select the \RPC Control directory, as shown here:

![](images/page_163_image_6.webp)

Typically, LPCs are used between a server process and one or more client processes of that server. An LPC connection can be established between two user-mode processes or between a kernel-mode component and a user-mode process. For example, as noted in Chapter 2, Win32 processes send occasional messages to the Win32 subsystem by using LPC. Also, some system processes use LPC to communicate, such as WinLogon and LSASS. An example of a kernel-mode component using LPC to talk to a user process is the communication between the security reference monitor and the LSASS process.

LPC is designed to allow three methods of exchanging messages:

A message that is shorter than 256 bytes can be sent by calling LPC with a buffer containing the message. This message is then copied from the address space of the sending process into system address space, and from there to the address space of the receiving process.

If a client and a server want to exchange more than 256 bytes of data, they can choose to use a shared section to which both are mapped. The sender places message data in the shared section and then sends a small message to the receiver with pointers to where the data is to be found in the shared section.

When a server wants to read or write larger amounts of data than will fit in a shared section, data can be directly read from or written to a client's address space. The LPC component supplies two functions that a server can use to accomplish this. A message sent by the first method is used to synchronize the message passing.

LPC exports a single executive object called the port object to maintain the state needed for communication. Although LPC uses a single object type, it has several kinds of ports:

■ Server connection port A named port that is a server connection request point. Clients can connect to the server by connecting to this port.

■ Server communication port An unnamed port a server uses to communicate with a particular client. The server has one such port per active client.

\- Client communication port An unnamed port a particular client thread uses to communicate with a particular server.

■ Unnamed communication port An unnamed port created for use by two threads in the same process.

LPC is typically used as follows: A server creates a named server connection port object. A client makes a connect request to this port. If the request is granted, two new unnamed ports, a client communication port and a server communication port, are created. The client gets a handle to the client communication port, and the server gets a handle to the server communication port. The client and the server will then use these new ports for their communication.

A completed connection between a client and a server is shown in Figure 3-21.

![](images/page_165_image_3.webp)

Figure 3-21

Use of LPC ports

## Conclusion

In this chapter, we've examined the key base system mechanisms on which the Windows NT executive is built. With this foundation laid, we're ready to explore the individual executive components in more detail, starting with processes and threads.