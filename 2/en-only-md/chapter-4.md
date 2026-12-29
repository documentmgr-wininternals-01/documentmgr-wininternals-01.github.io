# Processes and Threads

This chapter explains the data structures and algorithms that deal with processes and threads in Microsoft Windows NT 4.0. The first section focuses on the internal structures that make up a process. In the second section, the steps involved in creating a process (and its initial thread) are outlined. Then comes the section on thread internals. The chapter concludes with a description of the thread-scheduling algorithms.

Where there are relevant performance counters or system variables, these are mentioned. Although this book is not a Microsoft Win32 programming book, the process-related and thread-related Win32 functions are listed so that you can pursue additional information on their use.

Because processes and threads touch so many components in Windows NT, a number of terms and data structures (such as working sets, objects and handles, the system memory heaps, and so on) are referred to in this chapter but are explained in detail elsewhere in the book. To fully understand this chapter, you need to be familiar with the terms and concepts explained in Chapter 1 and Chapter 2, such as the difference between a process and a thread, the Windows NT virtual address space layout, the difference between user mode and kernel mode, and the role of key system components such as the executive, kernel, and hardware abstraction layer (HAL).

## Process Internals

This section describes the key Windows NT process data structures. Also listed are key system variables, performance counters, and functions and tools that relate to processes.

## Data Structures

Each Windows NT process is represented by an executive process (EPROCESS) block. Besides containing many attributes about a process, an EPROCESS block contains and points to a number of other related data structures. For example, each process has one or more threads, represented by executive thread (ETHREAD) blocks. (Thread data structures are explained in the section "Thread Internals" on page 171) The EPROCESS block and its related data structures exist in system space, with the exception of the process environment block (PEB), which exists in the process address space (since it contains information that is modified by user-mode code).

In addition to the EPROCESS block, the Win32 subsystem process (CSRSS) maintains a parallel structure for each Windows NT process that executes a Win32 program. Also, the kernel-mode part of the Win32 subsystem (WIN32K.SYS) has a per-process data structure that is created the first time a thread calls a Win32 USER or GDI function that is implemented in kernel mode.

Figure 4-1 is a simplified diagram of the process and thread data structures. Each data structure shown in the figure is described in detail in this chapter.

![](images/page_167_image_4.webp)

Figure 4-1

Data structures associated with processes and threads

First let's focus on the process block. (We'll get to the thread block in the section "Thread Internals" later in the chapter.) Figure 4-2 shows the key fields in an EPROCESS block.

![](images/page_168_image_2.webp)

Figure 4-2

Structure of an executive process block

![](images/page_169_image_1.webp)

## EXPERIMENT: Displaying the Format of an EPROCESS Block

For a list of most of the fields that make up an EPROCESS block and their offsets in hexadecimal, type !processfields in the kernel debugger. (To learn how to set up and use the kernel debugger, see page 21 in Chapter 1.) The output looks like this:

| CloneRoot: | 0x178 |
| --- | --- |
| NumberOfPrivatePages: | 0x17c |
| NumberOfLockedPages: | 0x180 |
| ForkWasSuccessful: | 0x15e |
| ExitProcessCalled: | 0x186 |
| CreateProcessReported: | 0x187 |
| SectionHandle: | 0x188 |
| Peb: | 0x18c |
| SectionBaseAddress: | 0x190 |
| QuotaBlock: | 0x194 |
| LastThreadExitStatus: | 0x198 |
| WorkingSetWatch: | 0x19c |
| InheritedFromUniqueProcessId: | 0x1a4 |
| GrantedAccess: | 0x1a8 |
| DefaultHardErrorProcessing: | 0x1ac |
| LdtInformation: | 0x1b0 |
| VadFreeHint: | 0x1b4 |
| VdmObjects: | 0x1b8 |
| ProcessMutant: | 0x1bc |
| ImageFileName[0]: | 0x1dc |
| VmTrimFaultValue: | 0x1ec |
| Win32Process: | 0x1f4 |
| Win32WindowStation: | 0x1a0 |

The !processfields command shows the format of a process block, not its contents. (The !process command actually dumps the contents of a process block. An annotated example of the output from this command is included later in this section, in Figure 4-5, on page 156.) Although some of the field names are self-explanatory, the output doesn't give the data type of the fields, nor does it show the format of the structures that are included within or pointed to by the EPROCESS block (such as the kernel process block, quota block, and so on). By examining the offsets, however, you can at least tell the length of a field. (Hint: Fields that are 4 bytes long and refer to some other structure are likely pointers.)

Table 4-1 explains some of the fields in the preceding experiment in more detail and includes references to other places in the book where you can find more information about them. As I’ve said before and will no doubt say again, processes and threads are such an integral part of Windows NT that it’s impossible to talk about them without referring to many other parts of the system. To keep this chapter manageable, however, I’ve covered those related subjects (such as memory management, security, objects, and handles) elsewhere.

Table 4-1 Contents of the EPROCESS Block

| Element | Purpose | Additional Reference |
| --- | --- | --- |
| Kernel process (KPROCESS) block | Common dispatcher object header, pointer to the process page directory, list of kernel thread (KTHREAD) blocks belonging to the process, default base priority, quantum, affinity mask, and total kernel and user time for the threads in the process. | Thread scheduling (page 184) |
| Process identification | Unique process ID, parent process ID, name of image being run, window station process is running on. |  |
| Quota block | Limits on nonpaged pool, paged pool, and page file usage plus current and peak process nonpaged and paged pool usage. (Note: This structure can be shared by several processes: all the system processes point to the single systemwide default quota block; all the processes in the interactive session share a single quota block set up by Winlogon [WINLOG-ON.EXE].) |  |
| Virtual address space descriptors (VAD) | Series of data structures that describes the status of the portions of the address space that exist in the process. | Memory management (Chapter 5) |
| Working set information | Pointer to working set list (MMWSL structure); current, peak, minimum, and maximum working set size; last trim time; page fault count; memory priority; outswap flags; page fault history. | Memory management (Chapter 5) |
| Virtual memory information | Current and peak virtual size, page file usage, hardware page table entry for process page directory. | Memory management (Chapter 5) |
| Exception local procedure call (LPC) port | Interprocess communication channel to which the process manager sends a message when one of the process's threads causes an exception. | Local procedure calls (Chapter 3, page 127) |
| Debugging LPC port | Interprocess communication channel to which the process manager sends a message when one of the process's threads causes a debug event. | Local procedure calls (Chapter 3, page 127) |
| Access token (ACCESS_TOKEN) | Executive object describing the security profile of this process. | Security (Chapter 6) |
| Handle table | Address of per-process handle table. | Object handles (Chapter 3, page 112) |
| Process environment block (PEB) | Image information (base address, version numbers, module list), process heap information, thread-local storage utilization.(Note: The pointers to the process heaps start at the first byte after the PEB.) | Page 166 |
| Win32 subsystem process block (W32PROCESS) | Process details needed by the kernel-mode component of the Win32 subsystem. |  |

Two key substructures of the executive process block are the kernel process (KPROCESS) block and the process environment block (PEB). The KPROCESS block (which is sometimes called the PCB, or process control block) is illustrated in Figure 4-3 and contains the basic information that the Windows NT kernel needs to schedule threads. (Page directories are covered in Chapter 5, and kernel thread blocks are described in more detail later in this chapter.)

![](images/page_172_image_3.webp)

Figure 4-3

Structure of the kernel process block

The PEB, which lives in the user process address space, contains information needed by the image loader, the heap manager, and other Win32 system DLLs that need to be writable from user mode. (The EPROCESS and KPROCESS blocks are accessible only from kernel mode.) The PEB is always mapped at address 0x7FFDF000. The basic structure of the PEB is illustrated in Figure 4-4 and is explained in more detail later in the chapter.

![](images/page_173_image_2.webp)

Figure 4-4

Fields of the process environment block

## System Variables

A few of the key system global variables that relate to processes are listed in Table 4-2. These variables are referred to later in the chapter, when the steps in creating a process are described.

## Performance Counters

Windows NT maintains a number of counters with which you can track the processes running on your system; you can retrieve these counters programmatically or view them with the Performance Monitor utility (PERFMON.EXE). Table 4-3 lists the performance counters relevant to processes (except for memory management-related counters, which are described in Chapter 5).

Table 4-2 Process-Related System Variables

| Variable | Type | Description |
| --- | --- | --- |
| PsActiveProcessHead | Queue header | List head of process blocks |
| PsIdleProcess | EPROCESS | Idle process block |
| PsInitialSystemProcess | Pointer to EPROCESS | Pointer to the process block of the initial system process (process ID 2) that contains the system threads |
| PspCreateProcess-NotifyRoutine | Array of 32-bit pointers | Array of pointers to routines to be called on process creation and deletion (maximum of eight) |
| PspCreateProcess-NotifyRoutineCount | DWORD | Count of registered process notification routines |
| PspCidTable | Pointer to HANDLE_TABLE | Handle table for process and thread client IDs |

Table 4-3 Process-Related Performance Counters

| Object: Counter | Function |
| --- | --- |
| Process: % Privileged Time | Describes the percentage of time that the threads in the process have run in kernel mode during a specified interval. |
| Process: % Processor Time | Describes the percentage of CPU time that the threads in the process have used during a specified interval. This count is the sum of % Privileged Time and % User Time. |
| Process: % User Time | Describes the percentage of time that the threads in the process have run in user mode during a specified interval. |
| Process: Elapsed Time | Describes the total elapsed time in seconds since this process was created. |
| Process: ID Process | Returns the process ID. This ID applies only while the process exists, because process IDs are reused. |
| Process: Thread Count | Returns the number of threads in the process. |

## Relevant Functions

For reference purposes, the Win32 functions that apply to processes are described in Table 4-4. For further information, consult the Win32 API documentation in the MSDN Library.

Table 4-4 Process-Related Functions

| Function | Description |
| --- | --- |
| CreateProcess | Creates a new process and thread using the caller's security identification |
| CreateProcess-AsUser | Creates a new process and thread and its primary thread using an alternate security identification and then executes a specified .EXE |
| OpenProcess | Returns a handle of the specified process object |
| ExitProcess | Exits the current process |
| TerminateProcess | Terminates a process |
| FlushInstruction-Cache | Empties another process's instruction cache |
| GetProcessTimes | Obtains another process's timing information, describing how much time the process has spent in user and kernel mode |
| GetExitCodeProcess | Returns the exit code for another process, indicating how and why the process shut down |
| GetCommandLine | Returns the command-line string passed to the process |
| GetCurrent-ProcessID | Returns the ID of the current process |
| GetProcessVersion | Returns the major and minor versions of the Windows version on which the specified process expects to run |
| GetStartupInfo | Returns the contents of the STARTUPINFO structure specified during CreateProcess |
| GetEnvironment-Strings | Returns the address of the environment block |
| GetEnvironment Variable | Returns a specific environment variable |
| Get/SetProcess-ShutdownParameters | Defines the shutdown priority and number of retries for the current process |

## Relevant Tools

A number of tools for viewing (and modifying) processes and process information are available. These tools are included within Windows NT itself and within the Windows NT Resource Kit, the Platform Software Development Kit (SDK), and the Device Driver Kit (DDK). The trouble is, you can't get all the information you need with one single tool—most information is available from more than one tool, and the data is sometimes identified by different names (and sometimes assigned different values) in each of the tools. To help you determine which tool to use to get the basic process information you need, consult Table 4-5. This table isn't a comprehensive list of all the information available about a process—for example, you'll find out what tools you can use to gather memory management information in Chapter 5—but if you need the basics, you'll find them here.

NOTE For a dynamic view of process data, use QuickSlice (QSLICE.EXE), the Task Manager (TASKMGR.EXE), or Process Monitor (PMON.EXE)—all other tools listed here take a snapshot of the system and present only a static view.

Table 4-5 Process-Related Tools

| Object | Taskman | PerfMon | Pview | Pviewer | Qslice | Pmon | Pstat | Pulist | Tlist | KD !process |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Process ID | ✓ | ✓ | ✓ | ✓ | ✓ |  | ✓ | ✓ | ✓ | ✓ |
| Image Name | ✓ |  | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Total CPU Time | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |
| % CPU Time | ✓ | ✓ |  | ✓ | ✓ | ✓ |  |  |  |  |
| Handle Count | ✓ |  |  |  |  |  |  |  |  |  |
| Thread Count | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |
| View Priority Class | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |
| % User Time |  | ✓ |  |  | ✓ |  |  |  |  |  |
| % Privileged Time |  | ✓ |  |  | ✓ |  |  |  |  |  |
| Total User Time |  |  | ✓ |  |  |  | ✓ |  |  | ✓ |
| Total Privileged Time |  |  | ✓ |  |  |  | ✓ |  |  | ✓ |
| Quota Limits |  |  | ✓ |  |  |  |  |  |  |  |
| Elapsed Time |  | ✓ | ✓ |  |  |  |  |  |  | ✓ |
| Creating Process |  |  |  |  |  |  |  |  | ✓ |  |
| Current Directory |  |  |  |  |  |  |  |  | ✓ |  |
| Command Line |  |  |  |  |  |  |  |  | ✓ |  |
| Security ID |  |  |  |  |  |  |  | ✓ |  |  |

![](images/page_177_image_1.webp)

## EXPERIMENT: Viewing Process Information

The built-in Windows NT Task Manager provides a quick list of the processes running on the system but not of threads within processes. You can start Task Manager in one of three ways: (1) press Ctrl-Shift-Esc, (2) right-click on the taskbar and select Task Manager, or (3) press Ctrl-Alt-Del and click the Task Manager button. Performance Monitor can also display most (but not all) process and thread information.

Several Windows NT Resource Kit utilities make it easy to get information about currently running processes: QuickSlice (QSLICE.EXE), Process Viewer (PVIEWER.EXE), Task List (TLIST.EXE), Process Status (PSTAT.EXE), Process Monitor (PMON.EXE), and Process User List (PULIST.EXE). Each of these utilities displays overlapping subsets of the information available about processes and threads. (Refer to Table 4-5.)

How do you determine the creator of a process? Although there is no documented Win32 service to retrieve this information, the Windows NT Resource Kit tlist /t command can display the “process tree,” which shows the relationship of a process to its parent. (It uses an undocumented system service call to get the information.) Here is an example output from tlist /t:

```txt
C:\>tlist /t
System Process (0)
System (2)
  smss.exe (21)
  csrss.exe (24)
  winlogon.exe (35)
  services.exe (41)
  spoolss.exe (69)
  llssrv.exe (94)
  LOCATOR.EXE (96)
  RpcSs.exe (112)
  inetinfo.exe (128)
  lsass.exe (44)
  nddeagnt.exe (119)
Explorer.exe (123) Program Manager
  OSA.EXE (121)
  WINWORD.EXE (117) Microsoft Word - msch02(s).doc
  cmd.exe (72) Command Prompt - tlist /t
  tlist.EXE (100)

    For an explanation of the system processes shown in this output, see Chapter 3.
```

Quick Slice gives a quick, dynamic view of the proportions of system and kernel time each of the processes currently running on your system is using. Online, the red part of the bar shows the amount of CPU time spent in kernel mode, and the blue part shows the user-mode time. (Although reproduced below in black and white, the bars in the online display are always red and blue.) The total of all bars shown in the QuickSlice window should add up to 100 percent of CPU time. To run QuickSlice, click the Start button and choose Programs, Resource Kit 4.0, Diagnostics, Quick Slice (or run QLICE.EXE in the Resource Kit directory). For example, try running a graphics-intensive application such as Windows Paint (MSPAINT.EXE). Open Quick Slice and Paint side by side, and draw squiggles in the Paint window. When you do so, MSPAINT.EXE will be running, as shown here:

![](images/page_178_image_2.webp)

For additional information about the threads in a process, you can also double-click on a process (on either the process name or the colored bar). Here you can see the threads within the process and the relative CPU time used by each thread (not across the system):

![](images/page_178_image_4.webp)

(continued)

## Viewing Process Information continued

The Process Viewer (PVIEWER.EXE) that comes with the Windows NT Resource Kit permits you to view information about the running processes and threads as well as to kill processes and change process priority classes. You can use this tool to view processes both on the local computer and on remote Windows NT machines across the network. This tool is also available in the Platform SDK and with Visual C++. (In both of these, it's called PVIEW.EXE.) Don't confuse PVIEWER.EXE with PVIEW.EXE in the Windows NT Resource Kit; PVIEW.EXE is a different utility entirely.

The Process Viewer is well documented in the Windows NT Resource Kit tools help file, but here's a quick overview of the options available to you. The basic display of the Process Viewer looks like this:

![](images/page_179_image_4.webp)

Here's what the various options do:

■ The Computer text box displays the name of the computer whose processes are currently displayed. Click the Connect button to browse for another computer.

■ The Memory Detail button shows memory management details about the selected process, such as the amount of memory committed to the process, the size of the working set, and so forth.

■ The Kill Process button kills the selected process. Be very careful which process you kill, since the process will have no chance to perform any cleanup.

■ The Refresh button refreshes the display—Process Viewer does not update the information unless you request it.

■ The Processor Time columns in the Process and Thread(s) list boxes show the total processor time the process or thread has used since it was created.

The Priority collection of radio buttons regulates the selected process's priority class (the Real-time priority class is not shown), and the Thread Priority collection displays the relative thread priorities of the threads within a process.

At the bottom of the screen, the number of context switches and the thread's dynamic priority, start address, and current PC are displayed.

To see the other displays of process and thread information, try running TLIST.EXE, PSTAT.EXE, PMON.EXE, and PULIST.EXE using the Run command on the Start menu. (None of these utilities are in the Windows NT Resource Kit Start menu folders.)

## Kernel Debugger !process Command

The !process command for the kernel debugger (described in Chapter 1) displays a subset of the information in an EPROCESS block. This output is arranged in two parts for each process. First you see the information about the process, as shown in Figure 4-5. (Not all the fields in the output are labeled here—only the parts germane to this section.)

<table><tr><td>EPROCESS address</td><td>Process ID</td><td>Address of process environment block</td><td>Process ID of parent process</td></tr><tr><td>PROCESS ff704020 Cid: 0075</td><td>Peb: 7ffdf000</td><td>ParentCid: 005d</td><td></td></tr><tr><td colspan="4">DirBase: 0063c000 ObjectTable: ff7063c8 TableSize: 70.</td></tr><tr><td colspan="4">Image: Explorer.exe</td></tr><tr><td colspan="4">VadRoot ff70d6e8 Clone 0 Private 229. Modified 236. Locked 0.</td></tr><tr><td colspan="4">FF7041DC MutantState Signalled OwningThread 0</td></tr><tr><td>Token</td><td colspan="3">e1462030</td></tr><tr><td>ElapsedTime</td><td colspan="3">0:01:19.0874</td></tr><tr><td>UserTime</td><td colspan="3">0:00:00.0991</td></tr><tr><td>KernelTime</td><td colspan="3">0:00:02.0613</td></tr><tr><td>QuotaPoolUsage[PagedPool]</td><td colspan="3">18317</td></tr><tr><td>QuotaPoolUsage[NonPagedPool]</td><td colspan="3">3824</td></tr><tr><td>Working Set Sizes (now,min,max)</td><td colspan="3">(727, 20, 45) (2908KB, 80KB, 180KB)</td></tr><tr><td>PeakWorkingSetSize</td><td colspan="3">757</td></tr><tr><td>VirtualSize</td><td colspan="3">29 Mb</td></tr><tr><td>PeakVirtualSize</td><td colspan="3">31 Mb</td></tr><tr><td>PageFaultCount</td><td colspan="3">1396</td></tr><tr><td>MemoryPriority</td><td colspan="3">FOREGROUND</td></tr><tr><td>BasePriority</td><td colspan="3">8</td></tr><tr><td>CommitCharge</td><td colspan="3">250</td></tr></table>

Time the process has been running, divided into user time and kernel time

## Figure 4-5

Process details of !process output

After the basic process output comes a list of the threads in the process. That output is explained in the section “Kernel Debugger !thread Output” on page 179. Other commands that display process information include !handle, which dumps the process handle table (described in more detail in the section “Object Handles and the Process Handle Table” in Chapter 3 on page 112). Process and thread security structures are described in Chapter 6.

## Flow of CreateProcess

So far in this chapter, you've seen the structures that are part of a process and the API functions with which you (and the operating system) can manipulate processes. You've also found out how you can use tools to view how processes interact with your system. But how did those processes come into being, and how do they exit once they've fulfilled their purpose? In the following sections, you'll discover how a Win32 process comes to life.

A Win32 process is created when an application calls the Win32 Create-Process function. Creating a Win32 process consists of several stages carried out in three parts of the operating system: the Win32 client-side library KERNEL-32.DLL, the Windows NT executive, and the Win32 subsystem process (CSRSS). Because of the multiple environment subsystem architecture of Windows NT, creating a Windows NT executive process object (which can be used by other subsystems) is separated from the work involved in creating a Win32 process. So, although the following description of the flow of the Win32 CreateProcess function is complicated, keep in mind that part of the work is specific to the semantics added by the Win32 subsystem as opposed to the core work needed to create a Windows NT executive process object.

The following list summarizes the main stages of a Win32 CreateProcess. The operations performed in each stage are described in detail in the subsequent sections.

1. Open the image file (.EXE) to be executed inside the process.

2. Create the Windows NT executive process object.

3. Create the initial thread (stack, context, and Windows NT executive thread object).

4. Notify the Win32 subsystem of the new process so that it can set up for the new process and thread.

5. Start execution of the initial thread (unless the CREATE\_SUSPENDED flag was specified).

6. In the context of the new process and thread, complete the initialization of the address space (such as load required DLLs) and begin execution of the program.

Figure 4-6 on the next page shows an overview of the stages Windows NT follows to create a process.

![](images/page_183_image_1.webp)

Figure 4-6

The main stages Windows NT follows to create a process

Before describing these stages in more detail, I should mention a few notes that pertain to all the stages.

In CreateProcess, the priority class for the new process is specified as independent bits in the CreationFlags parameter. Thus, you can specify more than one priority class for a single CreateProcess call. Windows NT resolves the question of which priority class to assign to the process by choosing the lowest-priority class set.

If no priority class is specified for the new process, the priority class defaults to Normal unless the priority class of the process that created it is Idle, in which case the priority class of the new process will be Idle as well.

If a Real-time priority class is specified for the new process and the process's caller doesn't have the Increase Scheduling Priority privilege, the High priority class is used instead. In other words, Create-Process doesn't fail just because the caller has insufficient privileges to create the process in the Real-time priority class; the new process just won't have as high a priority.

All windows are associated with desktops, the graphical representation of your workspace. If no desktop is specified in CreateProcess, the process is associated with the caller's current desktop.

Enough background. The steps of CreateProcess are described in detail in the following sections.

NOTE Many steps of CreateProcess are related to the setup of the process virtual address space and hence refer to many memory management terms and structures, which are defined in Chapter 5.

## Stage 1: Opening the Image to Be Executed

As illustrated in Figure 4-7, the first stage in CreateProcess is to find the appropriate Win32 image that will run the executable file specified by the caller and to create a section object to later map it into the address space of the new process. If no image name is specified, the first token of the command line (defined to be the first part of the command-line string ending with a space or tab that is a valid file specification) is used as the image filename.

![](images/page_185_image_1.webp)

Figure 4-7

Figure 47 Choosing a Win32 image to activate

If the executable file specified is a Win32 .EXE, it is used directly. If it is not a Win32 .EXE (for example, if it's an MS-DOS, a Win16, a POSIX, or an OS/2 application), CreateProcess goes through a series of steps to find a Win32 "support image" to run it. This process is necessary because non-Win32 applications are not run directly—Windows NT instead uses one of a few special support images that in turn are responsible for actually running the non-Win32 program. For example, if you attempt to run a POSIX application, CreateProcess identifies it as such and changes the image to be run on the Win32 executable file POSIX.EXE. If you attempt to run an MS-DOS or a Win16 executable, the image to be run becomes the Win32 executable NTVDM.EXE. In short, you can't directly create a process that is not a Win32 process. If Windows NT can't find a way to resolve the activated image as a Win32 process (as shown in Table 4-6), CreateProcess fails.

Specifically, the decision tree that CreateProcess goes through to run an image is as follows:

If the image is an OS/2 1.x application, the image to be run changes to OS2.EXE and CreateProcess restarts at Stage 1. (OS2.EXE begins only on x86-compatible processors; OS/2 images are not supported on RISC processors.)

If the image is an MS-DOS application with an .EXE, a .COM, or a .PIF extension, a message is sent to the Win32 subsystem to check whether an MS-DOS support process (NTVDM.EXE, specified in the registry key HKLM\System...\Control\WOW\cmdline) has already been created for this session. If a support process has been created, it is used to run the MS-DOS application (the Win32 subsystem sends the message to the VDM (Virtual DOS Machine) process to run the new image) and CreateProcess returns. If a support process has not been created, the image to be run changes to NTVDM.EXE and Create-Process restarts at Stage 1.

Table 4-6 Decision Tree for Stage 1 of CreateProcess

| If the image is a/an | This image will run | And this will happen |
| --- | --- | --- |
| POSIX executable file | POSIX.EXE | CreateProcess restarts Stage 1 |
| OS/2 1.x image | OS2.EXE | CreateProcess restarts Stage 1 |
| MS-DOS application with an .EXE, a .COM, or a .PIF extension | NTVDM.EXE | CreateProcess restarts Stage 1 |
| Win16 application | NTVDM.EXE | CreateProcess restarts Stage 1 |
| Command procedure | CMD.EXE | CreateProcess restarts Stage 1 |
| MS-DOS application with a .BAT or a .CMD extension |  |  |

If the file to run has a .BAT or a .CMD extension, the image to be run becomes CMD.EXE, the Windows NT command prompt, and CreateProcess restarts at Stage 1. (The name of the batch file is passed as the first parameter to CMD.EXE.)

If the image is a Win16 (Windows 3.1) executable, CreateProcess must decide whether a new VDM process must be created to run it or whether it should use the default systemwide shared VDM process (which might not yet have been created). This decision is controlled by the CreateProcess flags CREATE\_SEPARATE\_WOW\_VDM and CREATE\_SHARED\_WOW\_VDM. If these flags are not specified, the default behavior is dictated by the registry field HKLM\System...\Control\WOW\DefaultSeparateVDM. If the application is to be run in a separate VDM, the image to be run changes to the value of HKLM\System...\Control\WOW\wowcmdline and CreateProcess

restarts at Stage 1. Otherwise, the Win32 subsystem sends a message to see whether the systemwide VDM process exists and can be used. (If the VDM process is running on a different desktop or the VDM process is not running under the same security as the caller, it can't be used and a new VDM process must be created.) If a systemwide VDM process can be used, the Win32 subsystem sends a message to it to run the new image and CreateProcess returns. If the VDM process hasn't yet been created (or if it exists but can't be used), the image to be run changes to the VDM support image and CreateProcess restarts at Stage 1.

At this point, CreateProcess has successfully opened a valid Windows NT executable file and created a section object for it. The object is not mapped into memory yet, but it is open. Just because a section object has been successfully created doesn't mean that the file is a valid Win32 image, however; it could be a DLL or a POSIX executable. If the file is a POSIX executable, the image to be run changes to POSIX.EXE and CreateProcess restarts from the beginning of Stage 1. If the file is a DLL, CreateProcess fails.

Now that CreateProcess has found a valid Win32 executable, it looks in the registry under \Software\Microsoft\Windows NT\CurrentVersion\Image File Execution Options to see whether a subkey with the filename and extension of the executable image (but without the directory and path information—for example, IMAGE.EXE) exists there. If it does, CreateProcess looks for a value named Debugger for that key. If the value is not null, the image to be run becomes the value of that key and CreateProcess restarts at Stage 1.

TIP You can take advantage of this CreateProcess behavior and debug the startup code of Windows NT service processes before they start rather than attach the debugger after starting the service, which doesn't allow you to debug the startup code. If you happen to be feeling mischievous, you can also exploit this behavior to confuse people by causing another file to be run rather than the one they specified.

## Stage 2: Creating the Windows NT Executive Process Object

At this point, CreateProcess has opened a valid Win32 executable file and created a section object to map it into the new process address space. Next it creates a Windows NT executive process object to run the image by calling the internal system function NtCreateProcess. Creating the executive process object involves the following substages:

A. Setting up the EPROCESS block

B. Creating the initial process address space

C. Creating the kernel process block

D. Concluding the setup of the process address space

E. Setting up the PEB

F. Completing the setup of the executive process object

NOTE The only time there won't be a parent process is during system initialization. After that point, a parent process is always required to provide a security context for the new process.

## Stage 2A: Setting Up the EPROCESS Block

This substage involves five steps:

1. Allocate and initialize the Windows NT EPROCESS block.

2. Set the new process's quota block to the address of its parent process's quota block, and increment the reference count for the parent's quota block.

3. Store the parent process's process ID in the InheritedFromUniqueProcessId field in the new process object.

NOTE The parent's process ID is stored so that you can determine the creator process. This information is not available through any Win32 function (it's not defined for Win32, although POSIX requires this information), but the Tlist utility in the Windows NT Server Resource Kit uses this information to show the process "tree" when the "/t" qualifier is specified as shown in the experiment "Viewing Process Information" on page 152.

4. Set the new process's exit status to STATUS\_PENDING.

5. Create the process's primary access token (a duplicate of its parent's primary token). New processes inherit the security profile of their parent (unless the CreateProcessAsUser function is used, which allows specification of a different access token for a new process).

## Stage 2B: Creating the Initial Process Address Space

The initial process address space consists of three pages:

■ Page directory

■ Hyperspace page

■ Working set list

To create these three pages, the following steps are taken:

1. Page table entries are created in the appropriate page tables to map the three initial pages listed above.

2. To account for these new pages, the value 3 is deducted from the system variable MmTotalCommittedPages and added to MmProcessCommit.

3. The systemwide default process minimum working set size (PsMinimumWorkingSet) is deducted from MmResidentAvailablePages.

4. The page table pages for the nonpaged portion of system space and the system cache are mapped into the process.

5. The process minimum and maximum working set size are set to the values of PsMinimumWorkingSet and PsMaximumWorkingSet, respectively.

## Stage 2C: Creating the Kernel Process Block

The next stage of CreateProcess is the initialization of the KPROCESS block, mentioned on page 147, which contains a pointer to a list of kernel threads. (The kernel has no knowledge of handles, so it bypasses the object table.) The kernel process block also points to the process's page table directory (used to keep track of the process's virtual address space), the total time the process's threads have executed, the process's default base-scheduling priority, the default processor affinity for the threads in the process, and the initial value of the process default quantum, which is taken from the value of PspForegroundQuantum[0], the first entry in the systemwide quantum array.

NOTE The initial quantum differs between Windows NT Workstation and Windows NT Server. For more information on thread quantums, turn to their discussion in the section “Thread Scheduling” on page 184.

## Stage 2D: Concluding the Setup of the Process Address Space

Setting up the address space for a new process is somewhat complicated, so let's look at what's involved a step at a time. To get the most out of this section, you should have some familiarity with the internals of the Windows NT memory manager, which are described in Chapter 5.

1. The virtual memory manager sets the value of the process's last trim time to the current time. This value is used by the working set manager (which runs in the context of the balance set manager system thread) to determine when to initiate working set trimming.

2. The page frame number (PFN) database for the page directory as well as the page directory entry, which maps hyperspace, are initialized.

3. The memory manager initializes the process's working set list—page faults can now be taken.

4. The major and minor version numbers are copied from the executable file to the EPROCESS block.

5. The section (created when the image file was opened) is now mapped into the new process's address space, and the process section base address is set to the base address of the image.

6. NTDLL.DLL is mapped into the process.

7. The systemwide national language support tables are mapped into the process's address space.

NOTE POSIX processes clone the address space of their parents, so they don't have to go through these steps to create a new address space. In the case of POSIX applications, the new process's section base address is set to that of its parent process, and the parent's PEB is cloned for the new process.

8. CreateProcess inserts the new process block at the end of Windows NT's list of active processes (PsActiveProcessHead).

## Stage 2E: Setting Up the PEB

CreateProcess allocates a page for the PEB and initializes a number of fields as shown in Table 4-7.

Table 4-7 Initial Values of the Fields of the PEB

| Field | Initial Value |
| --- | --- |
| ImageAddress | Base address of section |
| NumberOfProcessors | KeNumberProcessors system variable |
| NtGlobalFlag | NtGlobalFlag system variable |
| CriticalSectionTimeout | MmCriticalSectionTimeout system variable |
| HeapSegmentReserve | MmHeapSegmentReserve system variable |
| HeapSegmentCommit | MmHeapSegmentCommit system variable |
| HeapDeCommitTotal-FreeThreshold | MmHeapDeCommitTotalFreeThresholdsystem variable |
| HeapDeCommitFree-BlockThreshold | MmHeapDeCommitFreeBlockThreshold system variable |
| NumberOfHeaps | 0 |
| MaximumNumber-OfHeaps | (Size of a page - size of a PEB) / 4 |
| ProcessHeaps | First byte after PEB |
| OSMajorVersion | NtMajorVersion system variable |
| OSMinorVersion | NtMinorVersion system variable |
| OSBuildNumber | NtBuildNumber system variable & 0x3FFF |
| OSPlatformId | 2 |

If the image file specifies explicit Win32 version values, this information replaces the initial values shown above. The mapping from image version information fields to PEB fields is shown in Table 4-8.

Table 4-8 Win32 Replacements for Initial PEB Values

| Field Name | Value Taken from Image Header |
| --- | --- |
| OSMajorVersion | OptionalHeader.Win32VersionValue & 0xFF |
| OSMinorVersion | OptionalHeader.Win32VersionValue >> 8) & 0xFF |
| OSBuildNumber | OptionalHeader.Win32VersionValue >> 16) & 0x3FFF |
| OSPlatformId | OptionalHeader.Win32VersionValue >> 30) ^ 0x2 |

Stage 2F: Completing the Setup of the Executive Process Object Before the handle to the new process can be returned, a few final setup steps must be completed:

1. The process handle table is initialized; if the duplicate handle flag is set for the parent process, any inheritable handles are copied from the parent's object handle table into the new process. (For more information about object handle tables, see Chapter 3.)

2. If you're running Windows NT Workstation and the image header specifies IMAGE\_FILE\_AGGRESIVE\_WS\_TRIM, the PS\_WS\_TRIM\_FROM\_EXE\_HEADER flag is set in the process block. If you're running Windows NT Workstation on a small-memory x86 system, the PS\_WS\_TRIM\_BACKGROUND\_ONLY\_APP flag is set in the process block.

3. If the image header characteristics IMAGE\_FILE\_UP\_SYSTEM\_ONLY flag is set (indicating that the image can run only on a uni-processor system), a single CPU is chosen for all the threads in this new process to run on. This choosing process is done by simply cycling through the available processors—each time this type of image is run, the next processor is used. In this way, these types of images are spread out across the processors evenly.

4. If the image specifies an explicit processor affinity mask (for example, a field in the configuration header), this value is copied to the PEB and later set as the default process affinity mask.

5. If the parent process had an event log section in its PEB, the event log is copied to the new process and a handle is duplicated to the section for the new process.

6. If systemwide auditing of processes is enabled (choose Audit from the Policies menu in the User Manager utility), the process's creation is written to the audit log.

7. The process's creation time is set, the handle to the new process is returned to the caller (CreateProcess in KERNEL32.DLL), and execution continues back in user mode.

## Stage 3: Creating the Initial Thread and Its Stack and Context

At this point, the Windows NT executive process object is completely set up. It still has no thread, however, so it can't do anything yet. Before the thread can be created, it needs a stack and a context in which to run, so these are set up first. The stack size for the initial thread is taken from the image—there is no way to specify another one.

Now the initial thread can be created, which is done by calling NtCreateThread. (For a detailed description of how a thread is created, see the section "Flow of CreateThread" on page 180.) The thread parameter (which can't be specified in CreateProcess but can be specified in CreateThread) is the address of the PEB. This parameter will be used by the initialization code that runs in the context of this new thread (as described in Stage 6). However, the thread won't do anything yet—it is created in a suspended state and is not resumed until the process is completely initialized (as described in Stage 5).

## Stage 4: Notifying the Win32 Subsystem About the New Process

After all of the necessary executive process and thread objects have been created, KERNEL32.DLL sends a message to the Win32 subsystem so that it can set up for the new process and thread. The message includes the following information:

■ Process and thread handles

■ Entries in the creation flags

ID of the process's creator

\- Flag indicating whether the process belongs to a Win32 application (so that CSRSS can determine whether or not to show the startup cursor)

The Win32 subsystem performs the following steps when it receives this message:

1. CreateProcess duplicates a handle for the process and thread. This step increments the usage count of the process and the thread from 1 (set at creation time) to 2.

2. If a process priority class is not specified, CreateProcess sets it to Normal, unless the creating process's priority class was Idle. In that case, it sets the new process priority class to Idle as well.

3. The CSRSS process block is allocated.

4. The new process's exception port is set to be the general function port for the Win32 subsystem so that the Win32 subsystem will receive a message when an exception occurs in the process. (For further information on exception handling, see Chapter 3.)

5. If the process is being debugged (that is, if it is attached to a debugger process), the process debug port is set to the Win32 subsystem's general function port. This setting ensures that Windows NT will send debug events that occur in the new process (such as thread creation and deletion, exceptions, and so on) as messages to the Win32 subsystem so that it can then dispatch the events to the process that is acting as the new process's debugger.

6. The CSRSS thread block is allocated and initialized.

7. CreateProcess inserts the thread in the list of threads for the process.

8. The count of processes in this session is incremented.

9. The process shutdown level is set to x280 (the default process shutdown level—see the documentation for SetProcessShutdown-Parameters).

10. The new process block is inserted into the list of Win32 subsystem-wide processes.

11. The per-process data structure used by the kernel-mode part of the Win32 subsystem (W32PROCESS structure) is allocated and initialized.

12. The application start cursor is displayed. This cursor is the familiar arrow with an hourglass attached—Windows NT's way of saying to the user, "I'm starting something, but you can use the cursor in the meantime." If the process doesn't make a GUI call after 2 seconds, the cursor reverts to the standard pointer. If the process does make a GUI call in the allotted time, CreateProcess waits 5 seconds for the application to show a window. After that time, CreateProcess will reset the cursor again.

## Stage 5: Starting Execution of the Initial Thread

At this point, the process environment has been determined, resources for its threads to use have been allocated, the process has a thread, and the Win32 subsystem knows about the new process. Unless the caller specified the CREATE\_SUSPENDED flag, the initial thread is now resumed so that it can start running and perform the remainder of the process initialization work that occurs in the context of the new process (Stage 6).

## Stage 6: Performing Process

## Initialization in the Context of the New Process

The new thread begins life running the kernel mode thread startup routine KiThreadStartup. (For a more detailed description of the thread startup steps leading to this, see the section "Flow of CreateThread" on page 180.) The KiThreadStartup routine performs the following steps:

1. Lowers the IRQL level from Dispatch level to APC (asynchronous procedure call) level.

2. Enables working set expansion.

3. Queues a user mode APC to the new thread to execute the user-mode thread startup routine LdrInitializeThunk inside NTDLL.DLL.

4. Lowers the IRQL level to 0, causing the APC to fire and LdrInitializeThunk to be called. The LdrInitializeThunk routine initializes the loader, heap manager, NLS tables, TLS array, and critical section structures. It then loads any required DLLs and calls the DLL entry points with the DLL\_PROCESS\_ATTACH function code.

5. If the process being created is a debuggee, all threads in the process are suspended. (Threads might have been created during step 3.) A create process message is then sent to the process's debug port (the Win32 subsystem function port because this is a Win32 process) so that the subsystem can deliver the process startup debug event (CREATE\_PROCESS\_DEBUG\_INFO) to the appropriate debugger process. KiThreadStartup then waits for the Win32 subsystem to get the reply from the debugger (via the ContinueDebug-Event function). When the Win32 subsystem replies, all the threads are resumed.

6. Finally, the image begins execution in user mode. This is done by creating a trap frame that specifies the previous mode as user and the address to return to as the main entry point of the image. Thus, when the trap that caused the thread to start execution in kernel mode is dismissed, the program begins running in user mode at the right place.

## Thread Internals

Now that we've dissected processes, let's turn our attention to the structure of a thread. Unless explicitly stated otherwise, you can assume that anything in this section applies to both normal user-mode threads and kernel-mode system threads (described in Chapter 3).

## Data Structures

At the operating system level, a Windows NT thread is represented by an executive thread (ETHREAD) block, which is illustrated in Figure 4-8 on the next page. The ETHREAD block and the structures it points to exist in the system address space, with the exception of the thread environment block (TEB), which exists in the process address space. In addition, the Win32 subsystem process (CSRSS) maintains a parallel structure for each thread created in a Win32 process. Also, for threads that have called a Win32 subsystem USER or GDI function, the kernel-mode portion of the Win32 subsystem (WIN32K.SYS) maintains a per-thread data structure (called the W32THREAD structure) that is pointed to by the ETHREAD block.

## Fibers vs. Threads

Beginning with Service Pack 3 for Windows NT 3.51, Microsoft has included fiber support within Windows NT. Fiber functions were added to the Win32 API set primarily for server applications being ported from UNIX that were designed to schedule their own threads rather than relying on a priority system.

Fibers are subsets of threads contained within a thread object. They are often called “lightweight” threads, and in terms of scheduling, they are invisible to the operating system. Whereas threads are allocated CPU time based on their thread priority (as discussed in the section “Thread Scheduling” on page 184), fibers are not allocated CPU time by the system at all. Instead, the programmer manually schedules the fibers to run. The scheduled fibers won’t run unless the thread in which they are contained is scheduled to run; once this condition is met, a fiber within a thread will run until it’s finished or until the fiber instructs Windows NT to run another fiber. For further information, see the documentation on the Win32 ConvertThreadToFiber, CreateFiber, and SwitchToFiber functions.

![](images/page_197_image_1.webp)

Figure 4-8 Structure of the executive thread block

Most of the fields illustrated in Figure 4-8 are self-explanatory. The first field is the kernel thread (KTHREAD) block. Following that are the thread identification information, the process identification information (including a pointer to the owning process so that its environment information can be accessed), security information in the form of a pointer to the access token and impersonation information, and finally, fields relating to LPC messages and pending I/O requests. As you can see in Table 4-9, some of these key fields are covered in more detail elsewhere in this book.

For more details on the internal structure of an ETHREAD block, you can use the kernel debugger !threadfields command to display the offsets in hexadecimal for almost every field in the structure. Although many of the field names are self-explanatory, the output does not give the data type of the fields, nor does it show the format of the structures that are included within or pointed to by the ETHREAD block.

Let's take a closer look at two of the key thread data structures referred to above: the KTHREAD block and the TEB. The KTHREAD block contains the information that the Windows NT kernel needs to access to perform thread scheduling and synchronization on behalf of running threads. Its layout is illustrated in Figure 4-9.

Table 4-9 Key Contents of the Executive Thread Block

| Element | Description | Additional Reference |
| --- | --- | --- |
| KTHREAD block | See Table 4-10 | Page 174 |
| Thread time information | Thread create and exit time |  |
| Process identification | Process ID and pointer to EPROCESS block of the process that the thread belongs to |  |
| Start address | Address of thread start routine |  |
| Impersonation information | Access token and impersonation level (if the thread is impersonating a client) | Security (Chapter 6) |
| LPC information | Message ID that the thread is waiting for and address of message | Local procedure calls (Chapter 3, page 137) |
| I/O information | List of pending I/O request packets (IRPs) | I/O system (Chapter 7) |

![](images/page_198_image_3.webp)

Figure 4-9

Structure of the kernel thread block

The key fields of the KTHREAD block are described briefly in Table 4-10.

Table 4-10 Key Contents of the KTHREAD Block

| Element | Description | Additional Reference |
| --- | --- | --- |
| Dispatcher header | Because the thread is an object that can be waited on, it starts with a standard kernel dispatcher object header. | Dispatcher objects (Chapter 3, page 127) |
| Execution time | Total user and kernel CPU time. |  |
| Kernel stack information | Base and upper address of kernel stack. | Memory management (Chapter 5) |
| Pointer to system service table | Each thread starts out with this field. pointing to the main system service table (KeServiceDescriptorTable). When a thread first calls a Win32 GUI service, its system service table is changed to one that includes the GDI and USER services in WIN32K.SYS. | System service dispatching (Chapter 3, page 99) |
| Scheduling information | Base and current priority, quantum, affinity mask, ideal processor, scheduling state, freeze count, suspend count. | Thread scheduling (page 184) |
| Wait blocks | The thread block contains four built-in wait blocks so that wait blocks don't have to be allocated and initialized each time the thread waits on something. (One is dedicated to timers.) | Synchronization (Chapter 3, page 123) |
| Wait information | List of objects the thread is waiting on, wait reason, time at which the thread entered the wait state. | Synchronization (page 123) |
| Mutant list | List of mutant objects owned by the thread. | Synchronization (page 123) |
| APC queues | List of pending user-mode and kernel-mode APCs, alertable flag. | APC queues (Chapter 3, page 93) |
| Timer block | Built-in timer block (also a corresponding wait block). |  |
| Queue list | List of queue objects the thread is waiting on. | Synchronization (page 123) |
| Pointer to TEB | Thread ID, TLS information, PEB pointer, GDI and OpenGL information. |  |

The TEB, illustrated in Figure 4-10, is the only data structure explained in this section that exists in the process address space (as opposed to the system space).

![](images/page_200_image_1.webp)

Figure 4-10

Fields of the thread environment block

The TEB stores context information for the image loader and various Win32 DLLs. Because these components run in user mode, they need a data structure writable from user mode. That is why this structure exists in the user address space instead of in the system space, where it would be writable only from kernel mode. You can find the address of the TEB with the kernel debugger !thread command.

## System Variables

As with processes, a number of Windows NT system variables control how threads run. Table 4-11 shows the kernel-mode system variables that relate to threads.

Table 4-11 Thread-Related System Variables

| Variable | Type | Description |
| --- | --- | --- |
| PspCreateThread-NotifyRoutine | Array of 32-bit pointers | Array of pointers to routines to be called on during thread creation and deletion (maximum of eight) |
| PspCreateThread-NotifyRoutineCount | DWORD | Count of registered thread-notification routines |

## Performance Counters

Most of the key information in the thread data structures is exported as performance counters, which are listed in Table 4-12. You can extract much information about the internals of a thread just by using the standard Performance Monitor utility.

Table 4-12 Thread-Related Performance Counters

| Object: Counter | Function |
| --- | --- |
| Process: Priority Base | Returns the current base priority of the process. This is the starting priority for threads created within this process. |
| Thread: % Privileged Time | Describes the percentage of time that the thread has run in kernel mode during a specified interval. |
| Thread: % Processor Time | Describes the percentage of CPU time that the thread has used during a specified interval. This count is the sum of % Privileged Time and % User Time. |
| Thread: % User Time | Describes the percentage of time that the thread has run in user mode during a specified interval. |
| Thread: Context Switches/Sec | Returns the number of context switches per second that the system is executing. The higher this number, the more threads of an equal priority are attempting to execute. |
| Thread: Elapsed Time | Returns the amount of CPU time (in seconds) that the thread has consumed. |
| Thread: ID Process | Returns the Process ID of the thread's process. This ID is valid only during the process's lifetime, because process IDs are reused. |
| Thread: ID Thread | Returns the thread's thread ID. This ID is valid only during the thread's lifetime, because thread IDs are reused. |

(continued)

| Object: Counter | Function |
| --- | --- |
| Thread: Priority Base | Returns the thread's current base priority. This number might be different from the thread's starting base priority. |
| Thread: Priority Current | Returns the thread's current dynamic priority. |
| Thread: Start Address | Returns the thread's starting virtual address (Note: This address will be the same for most threads. |
| Thread: Thread State | Returns a value from 0 through 7 relating to the current state of the thread. |
| Thread: Thread Wait Reason | Returns a value from 0 through 19 relating to the reason why the thread is in a wait state. |

## Relevant Functions

Table 4-13 shows the Win32 functions for creating and manipulating threads. This table doesn't include functions that have to do with thread scheduling and priorities—those are included in the section "Thread Scheduling" later in this chapter.

Table 4-13 Win32 Thread Functions

| Function | Description |
| --- | --- |
| CreateThread | Creates a new thread |
| CreateRemoteThread | Creates a thread in another process |
| ExitThread | Ends execution of a thread normally |
| TerminateThread | Terminates a thread |
| GetExitCodeThread | Gets another thread's exit code |
| GetThreadTimes | Returns another thread's timing information |
| Get/SetThreadContext | Returns or changes a thread's CPU registers |
| GetThreadSelectorEntry | Returns another thread's descriptor table entry (applies only to x86 systems) |

## Relevant Tools

Besides Performance Monitor, several other tools expose various elements of the state of Windows NT threads. (The tools that show thread-scheduling information are listed in the section “Thread Scheduling” on page 184). These are itemized in Table 4-14.

NOTE To display thread details with Tlist, you must type tlist xxx, where xxx is a process image name or window title. (Wildcards are supported.)

Table 4-14 Thread-Related Tools and Their Functions

| Object | Perfmon | Pview | Pviewer | Pstat | Qslice | Tlist | KD !thread |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Thread ID | ✓ | ✓ |  | ✓ |  | ✓ | ✓ |
| Actual start address | ✓ | ✓ | ✓ | ✓ |  |  | ✓ |
| Win32 start address |  |  |  |  |  | ✓ | ✓ |
| Current address | ✓ | ✓ | ✓ |  |  |  | ✓ |
| Number of context switches | ✓ | ✓ | ✓ | ✓ |  |  |  |
| Total user time |  | ✓ |  | ✓ |  |  | ✓ |
| Total privileged time |  | ✓ |  | ✓ |  |  | ✓ |
| Elapsed time | ✓ | ✓ |  |  |  |  | ✓ |
| Thread state | ✓ |  |  | ✓ |  | ✓ | ✓ |
| Reason for wait state | ✓ |  |  | ✓ |  | ✓ | ✓ |
| Last error |  |  |  |  |  | ✓ |  |
| Security descriptor |  |  | ✓ |  |  |  |  |
| Access token |  |  | ✓ |  |  |  |  |
| Percentage of CPU time | ✓ |  |  |  | ✓ |  |  |
| Percentage of user time | ✓ |  | ✓ |  | ✓ |  |  |
| Percentage of privileged time | ✓ |  | ✓ |  | ✓ |  |  |
| Address of TEB |  |  |  |  |  |  | ✓ |
| Address of ETHREAD |  |  |  |  |  |  | ✓ |
| Objects waiting on |  |  |  |  |  |  | ✓ |

## Kernel Debugger !thread Output

The kernel debugger !thread command dumps a subset of the information in the thread data structures. Some key elements of the information displayed by the kernel debugger cannot be displayed by any Windows NT utility: internal structure addresses; priority details; stack information; the pending I/O request list; and, for threads in a wait state, the list of objects the thread is waiting on. (Refer back to Table 4-14.)

To display thread information, use either the !process command (which displays all the thread blocks after displaying the process block) or the !thread command to dump a specific thread. The output of the thread information, along with some annotations of key fields, is shown in Figure 4-11.

![](images/page_204_image_4.webp)

## EXPERIMENT: Viewing Thread Information

The following output is the detailed display of a process using the Tlist utility in the Windows NT Resource Kit. Notice that the thread list shows the actual Win32 start address. (All the other utilities that show the thread start address show the actual start address, not the Win32 start address.)

```yaml
C:\> tlist winword
155 WINWORD.EXE      Microsoft Word - Document1
  CWD:     C:\book\
CmdLine: "C:\MSOffice\Winword\WINWORD.EXE"
 VirtualSize:   64448 KB   PeakVirtualSize:   106748 KB
 WorkingSetSize:  1104 KB   PeakWorkingSetSize:  6776 KB
 NumberOfThreads: 4
  156 Win32StartAddr:0x5032cfdb LastErr:0x00000000 State:Waiting
  167 Win32StartAddr:0x00022982 LastErr:0x00000000 State:Waiting
  192 Win32StartAddr:0x77fde4b2 LastErr:0x00000000 State:Waiting
  196 Win32StartAddr:0x77fd694a LastErr:0x00000000 State:Waiting
                  0x50000000 WINWORD.EXE
  4.0.1381.4 shp  0x77f60000 ntdll.dll
                  0x50800000 wwintl32.dll
  4.0.1381.4 shp  0x77f00000 KERNEL32.dll
    :
    :
    list of DLLs loaded in process
```

![](images/page_205_image_1.webp)

Figure 4-11 Output of !thread

## Flow of CreateThread

A thread's life cycle starts when a program creates a new thread. The request filters down to the Windows NT executive, where the process manager allocates space for a thread object and calls the kernel to initialize the kernel thread block. The steps in the following list are taken inside the Win32 CreateThread function in KERNEL32.DLL to create a Win32 thread. The work that occurs inside the Windows NT executive are substeps of step 3, and the work that occurs in the context of the new thread are substeps of step 7. Because process creation includes creating a thread, some of the information here is repeated from the earlier description of the flow of CreateProcess.

1. CreateThread creates a user-mode stack for the thread in the process's address space.

2. CreateThread initializes the thread's hardware context (CPU architecture-specific). (For further information on the thread context block, see the Win32 API reference documentation on the CONTEXT structure.)

3. NtCreateThread is called to create the executive thread object in the suspended state. The following steps execute in kernel mode inside the Windows NT executive and kernel:

a. The thread count in the process object is incremented.

b. An executive thread block (ETHREAD) is created and initialized.

c. A thread ID is generated for the new thread.

d. The thread's kernel stack is allocated from the nonpaged pool.

e. The TEB is set up in the user-mode address space of the process.

f. The thread start address (KiThreadStartup) and the user's specified Win32 start address are stored in the ETHREAD block. The thread starts execution in KiThreadStartup, which performs thread-specific initialization, and then the actual thread routine specified by the caller of CreateThread is invoked.

g. KeInitializeThread is called to set up the KTHREAD block. The thread's initial and current base priorities are set to the process's base priority, and its affinity and quantum are set to that of the process. This function also sets the initial thread ideal processor based on the process thread seed (a random number set during CreateProcess). The seed is then incremented so that each thread in the process will have a different ideal processor, assuming the system has more than one. KeInitializeThread next sets the thread's state to Initialized and initializes the machine-dependent hardware context for the thread, including the context, trap, and exception frames. The thread's context is set up so that the thread will start in kernel mode at the systemwide startup routine KiThreadStartup (described in step 6a).

h. Any registered systemwide thread creation notification routines are called.

i. The thread's access token is set to point to the process access token, and an access check is made to determine whether the caller has the right to create the thread. This check will always succeed if you are creating a thread in the local process but might not if you are using CreateRemoteThread to create a thread in another process.

4. CreateThread notifies the Win32 subsystem about the new thread, and the subsystem does some setup work for the new thread.

5. The thread handle and the thread ID (generated during step 3) are returned to the caller.

6. Unless the caller created the thread with the CREATE\_SUSPENDED flag set, the thread is now resumed so that it can be scheduled for execution. When the thread starts running, it executes the following additional steps (in the context of the new thread) before calling the actual user's specified start address. (A flowchart of this final part of thread creation is shown in Figure 4-12.)

a. KiThreadStartup lowers the thread's IRQL level from Dispatch level to APC level and then calls the system initial thread routine, Psp-UserThreadStartup. The user-specified thread start address is passed as a parameter to this routine.

b. The system initial thread routine enables working set expansion and then queues a user mode APC to run the image loader initialization routine (LdrInitializeThunk in NTDLL.DLL). The IRQL (interrupt request level) is lowered to 0, thus causing the pending APC to fire.

c. The loader initialization routine then performs a number of additional thread-specific initialization steps, such as calling loaded DLLs to notify them of the new thread. (The detailed steps of the initialization of the Win32 subsystem DLLs, such as USER32, KERNEL32, and GDI32, are not covered in this edition of the book.)

d. If the process has a debugger attached, the thread startup routine suspends all other active threads in the process and notifies the Win32 subsystem so that it can deliver the thread startup debug event (CREATE\_THREAD\_DEBUG\_INFO) to the appropriate debugger process. It then waits for the Win32 subsystem to get the reply from the debugger (via the ContinueDebugEvent function). When the Win32 subsystem replies, all the threads are resumed.

e. Finally, the main thread begins execution in user mode at the entry point to the image being run. Execution begins when the trap that started the thread execution using a trap frame (built earlier when the kernel thread block was being initialized) that specifies previous mode as user and the PC as the start address of the thread is dismissed.

## Thread Startup

## Inside new thread

![](images/page_208_image_3.webp)

Figure 4-12

In-context thread initialization

## Thread Scheduling

This section describes the Windows NT scheduling policies and algorithms. The first subsection gives a condensed description of how scheduling works on Windows NT and a definition of key terms. Then Windows NT priority levels are described from both the Win32 API and the Windows NT kernel points of view. After a review of the relevant Win32 functions and Windows NT utilities and tools that relate to scheduling, the detailed data structures and algorithms that comprise the Windows NT scheduling system are presented.

## Overview of Windows NT Scheduling

Windows NT implements a priority-driven, preemptive scheduling system—the highest-priority runnable (ready) thread always runs, with the caveat that the thread chosen to run might be limited by the processors on which the thread is allowed to run, a phenomenon called processor affinity. By default, threads can run on any available processor, but you can alter processor affinity by using one of the Win32 scheduling functions.

When a thread is selected to run, it runs for an amount of time called a quantum. A quantum is the length of time a thread is allowed to run before Windows NT interrupts the thread to find out whether another thread at the same priority level is waiting to run or whether the thread's priority needs to be reduced. Quantum values can vary from thread to thread (and differ between Windows NT Workstation and Windows NT Server). (Quantums are described in more detail on page 195.) A thread might not get to complete its quantum, however. Because Windows NT implements a preemptive scheduler, if another thread with a higher priority becomes ready to run, the currently running thread is preempted before finishing its time slice. In fact, a thread can be selected to run next and be preempted before even beginning its quantum!

The Windows NT scheduling code is implemented in the kernel. There is no single “scheduler” module or routine, however—the code is spread throughout the kernel in which scheduling-related events occur. The routines that perform these duties are collectively called the kernel’s dispatcher. Thread dispatching occurs at IRQL 2 and is triggered by any of the following events:

A thread becomes ready to execute—for example, a newly created thread or one just released from the wait state.

A thread leaves the running state because its time quantum ends, it terminates, or it enters a wait state.

A thread's priority changes, either because of a system service call or because Windows NT itself changes the priority value. (See the section "Adjusting Thread Scheduling" on page 204.)

■ The processor affinity of a running thread changes.

At each of these junctions, Windows NT must determine which thread should run next. When Windows NT selects a new thread to run, it performs a context switch to it. A context switch is the procedure of saving the volatile machine state associated with a running thread, loading another thread's volatile state, and starting the new thread's execution.

As already noted, Windows NT schedules at the thread granularity. This makes sense when you consider that processes don't run but only provide resources and a context in which their threads run. Because scheduling decisions are made strictly on a thread basis, no consideration is given to what process the thread belongs to. For example, if process $A$ has 10 runnable threads and process $B$ has 2 runnable threads, and all 12 threads are at the same priority, each thread would receive one-twelfth of the CPU time—Windows NT wouldn't give 50 percent of the CPU to process $A$ and 50 percent to process $B$.

To understand the thread-scheduling algorithms, you must first understand the priority levels that Windows NT uses.

![](images/page_210_image_6.webp)

## EXPERIMENT: Thread-Scheduling State Changes

You can watch thread-scheduling state changes with Performance Monitor. This utility can be useful when you're debugging a multi-threaded application if you're unsure about the state of the threads running in the process. To watch thread-scheduling stage changes using Performance Monitor, follow these steps:

1. Run the Notepad utility (NOTEPAD.EXE).

2. Start Performance Monitor. (Select chart view if you're in some other view.)

3. Choose Chart from the Options menu. Change the chart vertical maximum to 7, and click OK. (As you'll see from the explanation text for the performance counter, thread states are numbers from 0 through 7.)

(continued)

## Thread-Scheduling State Changes continued

4. Click the + (or press Ctrl-I) to bring up the Add Counters dialog box.

5. Select the Thread object, and then select the Thread State counter. Click the Explain button to see the definition of the values.

6. Go to the Instance box and scroll down until you see the Note-pad process; select it, and click the Add button.

7. Scroll down in the Instance box to the PerfMon process, select its second thread (thread 1), and add it to the chart by clicking the Add button. You should see something like this:

![](images/page_211_image_6.webp)

8. Now close the Add To Chart dialog box by clicking Done.

9. You should see the state of the Notepad thread as a 5, which, as shown in the explanation text in the dialog box, represents the wait state. (The thread is waiting for GUI input.) PerfMon, on the other hand, is in the running state (2): the thread you selected is the thread that is gathering the thread states, so when it goes to look at the state of the threads, it is, of course, running.

10. Now bring Notepad to the foreground (Alt-Tab to it or click its icon in the taskbar), and drag it around rapidly across the screen. You should see the thread move from Waiting to Ready and back. When you see it in the ready state, PerfMon is catching Notepad while it has some window message pending, and the thread that is processing it is ready to run. You should see a display like this:

![](images/page_212_chart_2.webp)

11. Again, you'll never see Notepad in the running state (unless you are on a multiprocessor system) because PerfMon is always in the running state when it gathers the state of the threads you are monitoring.

## Priority Levels

As illustrated in Figure 4-13, internally, Windows NT uses 32 priority levels, ranging from 0 through 31. These values divide up as follows:

■ Sixteen real-time levels (16–31)

■ Fifteen variable levels (1–15)

■ One system level (0), reserved for the zero page thread

Thread priority levels are assigned from two different perspectives: those of the Win32 API and those of the Windows NT kernel. The Win32 API first organizes processes by the priority class to which they are assigned at creation (Real-time, High, Normal, or Idle) and then by the relative priority of the individual threads within those processes (Time-critical, Highest, Above-normal, Normal, Below-normal, Lowest, and Idle).

![](images/page_213_image_1.webp)

Figure 4-13 Thread priority levels

To the Win32 API, each thread has a priority based on a combination of its process priority class and its relative thread priority. The mapping from Win32 priority to internal Windows NT numeric priority is shown in Table 4-15.

Table 4-15 Win32 vs. Windows NT Kernel Priorities Win32 process priority classes

Win32 thread priorities

|  | Real time | High | Normal | Idle |
| --- | --- | --- | --- | --- |
| Time critical | 31 | 15 | 15 | 15 |
| Highest | 26 | 15 | 10 | 6 |
| Above normal | 25 | 14 | 9 | 5 |
| Normal | 24 | 13 | 8 | 4 |
| Below normal | 23 | 12 | 7 | 3 |
| Lowest | 22 | 11 | 6 | 2 |
| Idle | 16 | 1 | 1 | 1 |

The priorities shown in Table 4-15 are thread base priorities. The row labeled “Normal” is also the process base priority for the four priority classes. Threads start out inheriting the process base priority, which can be changed with Task Manager (as described in the section “Relevant Tools” on page 190) or with the Win32 SetProcessPriority function.

Normally, the process base priority (and hence the starting thread base priority) will be one of the values in the “Normal” row above (24, 13, 8, or 4). Some Windows NT system processes (such as the session manager, service controller, and local security authentication server), however, have a base process priority slightly higher than the default for the Normal class (8). This is so that the threads in these processes will all start at a higher priority than the default value of 8. A system process accomplishes this by using internal Windows NT functions to set its process base priority to a numeric value other than its default starting Win32 base priority.

Whereas a process has only a single priority value (base priority), each thread has two priority values: current and base. As you'll see (in the section "Adjusting Thread Scheduling" on page 204), the current priority for threads in the dynamic range (1 through 15) might be, and often is, higher than the base priority. Threads in the real-time range (16 through 31) never have their priority adjusted by Windows NT, so they always have the same base and current priority.

## Win32 Scheduling APIs

The Win32 API functions that relate to thread scheduling are shown in Table 4-16. (For more information, see the Win32 API reference documentation.)

Table 4-16 Scheduling-Related APIs and Their Functions

| API | Function |
| --- | --- |
| Suspend/ResumeThread | Suspends or resumes a paused thread from execution. |
| Get/SetPriorityClass | Returns or sets a process's priority class (base priority). |
| Get/SetThreadPriority | Returns or sets a thread's priority (relative to its process base priority). |
| Get/SetProcessAffinityMask | Returns or sets a process's affinity mask. |
| SetThreadAffinityMask | Sets a thread's affinity mask (must be a subset of the process's affinity mask) for a particular set of processors, restricting it to running on those processors. |

(continued)

Table 4-16 continued

| API | Function |
| --- | --- |
| Get/SetThreadPriorityBoost | Returns or sets the ability for Windows NT to boost the priority of a thread temporarily (applies only to threads in the dynamic range). |
| SetThreadIdealProcessor | Establishes a preferred processor for a particular thread but does not restrict the thread to that processor. |
| Get/SetProcessPriorityBoost | Returns or sets the default priority boost control state of the current process. (This function is used to set the thread priority boost control state when a thread is created.) |
| SwitchToThread | Yields execution for one quantum to another thread that is ready to run on the current processor. |
| Sleep | Puts the current thread into a wait state for a specified time interval (figured in milliseconds [msec]). A zero value relinquishes the rest of the thread's quantum. |
| SleepEx | Causes the current thread to go into a wait state until either an I/O completion callback is completed, an APC is queued to the thread, or the specified time interval ends. |

## Relevant Tools

As illustrated in Table 4-17, you can view (and change) the base-process priority class with Task Manager, Pview, or Pviewer. You can view the numeric base-process priority value with PerfMon or Pstat. You can view thread priorities with Performance Monitor, Pview, Pviewer, and Pstat. There is no general utility to change relative thread priority levels, however.

Table 4-17 Scheduling-Related Tools

| Object | Taskman | PerfMon | Pviewer | Pview | Pstat | KD !thread |
| --- | --- | --- | --- | --- | --- | --- |
| Process priority class | ✓ |  | ✓ | ✓ |  |  |
| Process base priority |  | ✓ |  |  | ✓ |  |
| Thread base priority |  | ✓ |  |  |  |  |
| Thread current priority |  | ✓ | ✓ | ✓ | ✓ | ✓ |

The only way to specify a starting priority class for a process is with the START command in the Windows NT command prompt.

![](images/page_216_image_2.webp)

## EXPERIMENT: Examining and Specifying Process and Thread Priorities

Try the following experiment:

1. From the command prompt, type start/realtime notepad.
Notepad should open.

2. Run Pview, and select NOTEPAD.EXE from the list of processes. You should see a dialog box like the one shown here. (The dynamic priority of the thread in Notepad is 24.)

![](images/page_216_image_7.webp)

3. The Task Manager can show you similar information. Press Ctrl-Shift-Esc to start the Task Manager, and turn to the Processes tab shown here. Right-click on the Notepad process, and select the Set Priority option, noting that Notepad's process priority class is Realtime, as shown on the following page.

Examining and Specifying Process and Thread Priorities continued

![](images/page_217_image_2.webp)

## Real-Time Priorities

You can raise or lower thread priorities within the dynamic range in any application; however, you must have the increase scheduling priority privilege to enter the real-time range. (If you attempt to move a process into the Real-time priority class and don't have the privilege, the operation doesn't fail—the High class is used.) Be aware that many important Windows NT kernel-mode system threads run in the real-time priority range, so if you spend excessive time running in this range, you might be blocking critical system functions in the memory manager, cache manager, local and network file systems, and even other device drivers. As noted earlier, you won't block hardware interrupts because they have a higher priority than any thread, but you might block system threads from running.

NOTE Although Windows NT has what are called real-time priority levels, it is not a true real-time operating system in that it doesn't provide a guaranteed interrupt latency or a way for threads to obtain a guaranteed execution time. For more information, see the MSDN Library article "Real-Time Systems and Microsoft Windows NT."

## Interrupt Levels vs. Priority Levels

As illustrated in Figure 4-14, all threads (whether they are running in user mode or kernel mode) run at IRQL 0 or 1. (For a description of how Windows NT uses interrupt levels, see page 86 in Chapter 3.) Threads normally run at IRQL 0. Only kernel mode APCs execute at IRQL 1, since they interrupt the execution of a thread. (For more information on APCs, see page 92 in Chapter 3.) Because of this, no thread, regardless of its priority, blocks hardware interrupts (although high-priority real-time threads can block the execution of important system threads).

Thread-scheduling decisions are made at IRQL 2 (called Dispatch level for thread dispatching). Thus, while the kernel is deciding which thread should run next, no thread can be running and possibly changing scheduling-related information (such as priorities). On a multiprocessor system, access to the thread-scheduling data structures is synchronized by acquiring the Dispatcher spinlock (KiDispatcherLock).

![](images/page_218_image_4.webp)

Figure 4-14

Interrupt priorities vs. thread priorities

## Thread States

Before you can comprehend the thread-scheduling algorithms and data structures, you need to understand the various execution states that a thread can be in. Figure 4-15 illustrates the state transitions for a Windows NT thread. More details on what happens at each transition are described later in this section.

![](images/page_219_image_3.webp)

Figure 4-15 Thread states

The thread states are as follows:

\- Ready When looking for a thread to execute, the dispatcher considers only the pool of threads in the ready state. These threads are simply waiting to execute.

\- Standby A thread in the standby state has been selected to run next on a particular processor. When the correct conditions exist, the dispatcher performs a context switch to this thread. Only one thread can be in the standby state for each processor on the system.

Running Once the dispatcher performs a context switch to a thread, the thread enters the running state and executes. The thread's execution continues until either the kernel preempts it to run a higher priority thread, its quantum ends, it terminates, or it voluntarily enters the wait state.

\- Waiting A thread can enter the wait state in several ways: a thread can voluntarily wait on an object to synchronize its execution, the operating system (the I/O system, for example) can wait on the thread's behalf, or an environment subsystem can direct the thread to suspend itself. When the thread's wait ends, depending on the priority, the thread either begins running immediately or is moved back to the ready state.

■ Transition A thread enters the transition state if it is ready for execution but its kernel stack is paged out of memory. For example, the thread's kernel stack might be paged out of memory. Once its kernel stack is brought back into memory, the thread enters the ready state.

\- Terminated When a thread finishes executing, it enters the terminated state. Once terminated, a thread object might or might not be deleted. (The object manager sets policy regarding when to delete the object.) If the executive has a pointer to the thread object, it can reinitialize the thread object and use it again.

## Quantum

As mentioned earlier in the chapter, a quantum is the amount of time a thread gets to run before Windows NT checks whether another thread at the same priority should get to run. If a thread completes its quantum and there are no other threads at its priority, Windows NT reschedules the thread to run for another quantum.

How long is a quantum? There is no simple answer, because a quantum can vary from thread to thread and from machine to machine. Also, there is no registry setting for a quantum. So how does Windows NT compute a quantum? Several factors come into play:

Each thread has a quantum value that represents how long the thread can run until its quantum expires. This value is not a time length but rather a simple integer value, which I'll call quantum units.

By default, threads start with a quantum value of 6 on Windows NT Workstation and 36 on Windows NT Server. The reason for the longer value on Windows NT Server is because of the assumption that when a server application wakes up as the result of a client

request, it should get enough CPU time to complete the request and go back into a wait state. Thus, threads on Windows NT Server run longer so that they can (hopefully) respond to whatever need they are answering within one quantum.

Each time the clock interrupts, the clock-interrupt routine deducts a fixed value (3) from the thread quantum. If the thread quantum is 0 or less, the quantum end processing is triggered and another thread might be selected to run. On Windows NT Workstation, since 3 is deducted each time the clock interrupt fires, a thread runs for 2 clock intervals; on Windows NT Server, a thread runs for 12 clock intervals.

The length of the clock interval varies according to hardware platform. The frequency of the clock interrupts is up to the HAL, not the kernel. For example, the clock interval for some Intel systems is 10 milliseconds, while for some other systems it is 15 milliseconds. Currently, all Digital Equipment Corporation (DEC) Alpha AXP systems have a clock interval of 7.8125 milliseconds.

\- On Windows NT Workstation, a quantum might be temporarily increased for the threads in the foreground application. Depending on the system setting, one of three quantum values might be added to the base quantum value. (This is described in the section “Quantum Stretching” on page 205.)

A quantum is doubled when Windows NT boosts a thread's priority to try to avoid priority inversion. (For more information, see the section "Priority Boosts for CPU Starvation" on page 210.)

When a thread comes out of a wait state, its quantum is adjusted. Threads in the real-time range (priority 16 through 31) have their quantum reset to the process default value. Threads in the dynamic priority range (priority 0 through 15) have their quantum decremented by 1. If this adjustment results in a 0 quantum, the quantum is reset to the process default value; if the thread is running with a boosted priority (see page 207), the priority is adjusted accordingly.

Table 4-18 lists the approximate values for the clock interval timer and the corresponding default thread quantums for several different hardware platforms.

Table 4-18 Architectural Differences in Default Quantum

| Processor | Clock Interval | Default Quantum on Windows NT Workstation | Default Quantum on Windows NT Server |
| --- | --- | --- | --- |
| Typical uniprocessor 486 | 10 msec | 20 msec | 120 msec |
| Typical uniprocessor Pentium, Pentium Pro | 15 msec | 30 msec | 180 msec |
| Some multiprocessor 486s | 10 msec | 20 msec | 120 msec |
| Other multiprocessor Intel systems | 15 msec | 30 msec | 180 msec |
| DEC AXP systems | 7.8 msec | 15.6 msec | 93.6 msec |

## Scheduling Data Structures

To make thread-scheduling decisions, the kernel maintains a set of data structures known collectively as the dispatcher database, which is illustrated in Figure 4-16. The dispatcher database keeps track of which threads are waiting to execute and which processors are executing which threads. The most important structure in the dispatcher database is the dispatcher ready queue (located at KiDispatcherReadyListHead). This queue is really a series of queues, one queue for each scheduling priority. The queues contain threads that are in the ready state, waiting to be scheduled for execution.

![](images/page_223_image_1.webp)

Figure 4-16 Dispatcher database

To speed up the selection of which thread to run or preempt, Windows NT maintains a 32-bit bitmask called the ready summary (KiReadySummary). Each bit set indicates one or more threads in the ready queue for that priority level. (Bit 0 represents priority 0, and so on.) Windows NT maintains another bitmask, the idle summary (KiIdleSummary), in which each set bit represents an idle processor.

As noted earlier, thread dispatching takes place at IRQL 2. In addition to preventing other threads from running, being at IRQL 2 synchronizes access to the dispatcher database. On a multiprocessor system, however, changes to the dispatcher database require the additional step of acquiring the kernel dispatcher spinlock (KiDispatcherLock).

## System Variables

Table 4-19 shows the kernel-mode system variables that are related to thread scheduling.

Table 4-19 Scheduling System Variables

| Variable | Type | Description |
| --- | --- | --- |
| KiDispatcherLock | Spinlock | Dispatcher spinlock |
| KeNumber Processors | Byte | Number of processors active in system |
| KeActiveProcessors | Bitmask (32 bits) | Bitmask of active processors in system |
| KiIdleSummary | Bitmask (32 bits) | Bitmask of idle processors |
| KiReadySummary | Bitmask (32 bits) | Bitmask of priority levels that have 1 or more ready threads |
| KiDispatcherReady ListHead | Array of 32 list entries | List heads for the 32 ready queues |
| PspForeground Quantum | Array of schar | Note: A quantum is measured in units of clock ticks.[0]=default thread quantum value – (6 on Windows NT Workstation, 36 on Windows NT Server)[1]=quantum for foreground threads(middle setting) – (12 on Windows NT Workstation, 36 on Windows NT Server)[2]=quantum for foreground threads (maximum setting) – (18 on Windows NT Workstation, 36 on Windows NT Server) |

## Scheduling Scenarios

Windows NT bases the question of “Who gets the CPU?” on thread priority; but how does this work in practice? The following sections illustrate just how priority-driven preemptive multitasking works on the thread level.

## Voluntary Switch

First a thread might voluntarily relinquish use of the processor by entering a wait state on some object (such as an event, mutex, semaphore, I/O completion port, process, thread, window message, and so on) by calling one of the many Win32 wait functions (such as WaitForSingleObject or WaitForMultipleObjects). Waiting on objects is described in more detail in Chapter 2.

Voluntary switching is roughly equivalent to a thread ordering an item that isn't ready to go at a fast-food counter. Rather than hold up the queue of the other diners, the thread will step aside and let the next thread execute its routine while the first thread's hamburger is being prepared. When the hamburger is ready, the first thread goes to the end of the ready queue of the priority level. However, as you'll see later in the chapter, most wait operations result in a temporary priority boost so that the thread can pick up its hamburger right away and start eating.

Figure 4-17 illustrates a thread entering a wait state and Windows NT selecting a new thread to run.

![](images/page_225_image_3.webp)

Figure 4-17 Voluntary switching

In Figure 4-17, the top block (thread) is voluntarily relinquishing the processor so that the next thread in the ready queue can run (as represented by the halo it has when in the Running column). Although it might appear from this figure that the relinquishing thread's priority is being reduced, it's not—it's just being moved to the wait queue of the object(s) the thread is waiting on. What about any remaining quantum for the thread? The quantum value is not reset when a thread enters a wait state—in fact, when the wait is satisfied, the thread's quantum value is decremented by 1 quantum unit, equivalent to one-third of a clock interval.

## Preemption

In this scheduling scenario, a lower-priority thread is preempted when a higher-priority thread becomes ready to run. This situation might occur for a couple of reasons.

A higher-priority thread's wait completes. (The event that the other thread was waiting on has occurred.)

■ A thread priority is increased or decreased.

In either of these cases, Windows NT must determine whether the currently running thread should still continue to run or whether it should be preempted to allow a higher-priority thread to run.

NOTE Threads running in kernel mode can be preempted by threads running in user mode—the mode in which the thread is running doesn't matter. The thread priority is the determining factor.

When a thread is preempted, it is put at the head of the ready queue for the priority it was running at so that it can finish its quantum when it gets to run again. Although the thread won't get to restart its time slice, it will get to complete any time remaining in its quantum. Figure 4-18 illustrates this situation.

![](images/page_226_image_6.webp)

Figure 4-18 Preemptive thread scheduling

In Figure 4-18, a thread with priority 18 emerges from a wait state and repossesses the CPU, causing the thread that had been running (at priority 16) to be bumped to the head of the ready queue. Notice that the bumped thread is not going to the end of the queue but to the beginning; when the preempting thread has finished running, the bumped thread can complete its quantum. In this example, the threads are in the real-time range; as explained in the section “Adjusting Thread Scheduling” on page 204, no dynamic priority boosts are allowed for threads in the real-time range.

If voluntary switching is roughly equivalent to a thread letting another thread place its lunch order while the first thread waits for its meal, preemption is roughly equivalent to a thread being bumped from its place in line because the president of the United States has just walked in and ordered a hamburger. The preempted thread doesn't get bumped to the back of the line but is simply moved aside while the president gets his lunch. As soon as the president leaves, the first thread can resume ordering its meal.

## Quantum End

When the running thread exhausts its CPU quantum, Windows NT must determine whether the thread's priority should be decremented and then whether another thread should be scheduled on the processor.

If the thread priority is reduced, Windows NT looks for a more appropriate thread to schedule. (For example, a more appropriate thread would be a thread in a ready queue with a higher priority than the new priority for the currently running thread.) If the thread priority is not reduced, Windows NT selects the next thread in the ready queue at that same priority level and moves the previously running thread to the tail of that queue (giving it a new quantum value and changing its state from running to ready). This case is illustrated in Figure 4-19. If no other thread of the same priority is ready to run, the thread gets to run for another quantum.

![](images/page_227_image_6.webp)

Figure 4-19 Quantum end thread scheduling

The fact that a thread has a quantum does not mean that it must finish the quantum. A thread might voluntarily relinquish control of the CPU before its time slice ends by going into a wait state, or it might be preempted before finishing its time slice by a thread with a higher priority. As discussed earlier, if the thread voluntarily relinquishes the CPU, it will start with a new quantum when it begins running again. If the thread is preempted, however, it moves to the head of the ready queue for the priority it was running at and, later, when it is scheduled again, finishes the remaining time slice it had already begun.

## Termination

When a thread finishes running (either because it returned from its main routine, called ExitThread, or was killed with TerminateThread), it moves from the running state to the terminated state. If there are no handles open on the thread object, the thread is removed from the process thread list and the associated data structures are deallocated and released.

## Context Switching

A thread's context and the procedure for context switching vary depending on the architecture of a processor. A typical context switch requires saving and reloading the following data:

■ Program counter

■ Processor status register

■ Other register contents

■ User and kernel stack pointers

A pointer to the address space in which the thread runs (the process's page table directory)

To make a context switch, the kernel saves the old thread's kernel stack pointer in the KTHREAD block and then sets the stack pointer to the new thread's kernel stack address. The kernel then saves the above information about the old the thread by pushing it onto the current thread's kernel-mode stack and updating the stack pointer. The kernel loads the new thread's context and, if the new thread is in a different process, loads the address of its page table directory (so that its address space is available) and flushes the translation buffer cache. If a kernel APC that needs to be delivered is pending, an interrupt at IRQL 1 is requested. Otherwise, control passes to the new thread's restored program counter and the thread resumes execution.

## Idle Thread

When no runnable thread exists on a CPU, Windows NT dispatches the per-CPU idle thread. Each CPU is allotted one idle thread since on a multiprocessor system one CPU can be executing a thread while other CPUs might have no threads to execute. Windows NT reports the priority of the idle thread as 0. In reality, however, such threads don't have a priority level because they run only when there are no threads to run. (Remember, only one thread per Windows NT system is actually running at priority 0—the zero page thread.) In fact, the idle loop runs at dispatch level (IRQL 2), polling for work to do: deferred procedure calls (DPCs) to deliver or threads to dispatch to. Although some details of the flow vary between architectures, the basic flow of control of the idle thread is as follows:

1. Enables and disables interrupts (allowing any pending interrupts to be delivered).

2. Checks whether any DPCs (described in Chapter 3) are pending on the processor. If DPCs are pending, clears the pending software interrupt and delivers them.

3. Checks whether a thread has been selected to run next on the processor, and if so, dispatches that thread.

4. Calls the HAL processor idle routine (in case any power management functions need to be performed).

Various Windows NT process viewer utilities report the idle process using different names. Task Manager calls it “System Idle Process,” Pview and Pviewer report it as “Idle,” Pstat calls it “Idle Process,” Tlist calls it “System Process,” and Qslice calls it “SystemProcess.” The names vary because there is no real process name in the process block; each utility had to pick its own name. No matter what it’s called, however, the Idle process is always process ID 0.

## Adjusting Thread Scheduling

In some situations, Windows NT adjusts the priority or quantum value of threads. The intent of these adjustments is to improve system throughput and responsiveness. Like any scheduling algorithms, however, these adjustments are not perfect, and they might not be beneficial to all applications.

NOTE Windows NT never boosts the priority of threads in the real-time range (16 through 31)—Windows NT assumes that if you're using the real-time thread priorities, you know what you're doing. Here are the four types of scheduling adjustments:

■ Increasing the quantum for the threads in the foreground process

■ Boosting priority upon wait completion

■ Boosting priority for threads entering a wait state

■ Boosting priority for threads that are not getting any CPU time

## Quantum Stretching

The first of these adjustments involves increasing the quantum for threads running inside the foreground application. The foreground application is the process that owns the thread that owns the window that is in focus. This adjustment occurs only on Windows NT Workstation and only to interactive processes (processes launched from the interactive session) in the Normal, High, or Real-time priority class.

If you open the System applet in the Control Panel and turn to the Performance tab, you'll see a dialog box like the one shown in Figure 4-20. The Application Performance section has a slider control with three settings: None, in the middle, and Maximum. This setting is stored in the registry in HKLM\System...\Control\PriorityControl\Win32PrioritySeparation. The value is 0, 1, or 2, corresponding to the three selections on the slider bar. (The default setting on all Windows NT systems is Maximum, or 2.)

![](images/page_230_image_9.webp)

Figure 4-20

Adjusting the foreground application's quantum

If you set the boost to None (the default), the foreground thread's quantum is the system default quantum. If set to the middle notch, the default quantum doubles. And if set to the Maximum setting, the default quantum triples. As mentioned earlier, Windows NT Server uses the same quantum value for foreground and background processes, regardless of the system performance boost setting.

When the foreground window changes, the Win32 subsystem changes the quantum values for all the threads in the foreground process by using the value of the Win32PrioritySeparation registry field as an index into a three-element array named PspForegroundQuantum. Each element in the array contains the quantum value that should be used for threads in the foreground process for the three application boost settings in Control Panel. The values of this array are shown in Table 4-20.

Table 4-20 Quantum Values at Each Boost Setting

| Boost Setting | System Variable | Windows NT Workstation | Windows NT Server |
| --- | --- | --- | --- |
| None | PspForegroundQuantum[0] | 6 | 36 |
| Middle | PspForegroundQuantum[1] | 12 | 36 |
| Maximum | PspForegroundQuantum[2] | 18 | 36 |

Quantum stretching is new to Windows NT 4.0. In earlier versions of Windows NT, the system increased the base priority of the threads in the foreground process by either 1 (middle setting) or 2 (Maximum setting). The problem with this approach was that when a process was brought into the foreground and run, it would completely block execution of background interactive processes because the foreground threads were running at a higher priority than the background threads.

For example, if you started a long-running spreadsheet recalculation and then switched to another application that was CPU-intensive (such as a graphics-intensive game), the spreadsheet process running in the background would get little CPU time even though, from the point of the user, both processes were running at the same priority class. Quantum stretching also does not prevent other background applications from running but does give the one in the foreground a little longer to run before relinquishing the processor. So, while this new method of increasing the quantum of foreground threads instead of their priority can reduce the quick responsiveness of foreground applications in relation to how they ran under Windows NT 3.x, it is fairer to background applications. Of course, if you do want to run an interactive application at a higher priority than all other interactive processes, you can always change the priority class to High using Task Manager (or use the start / high command from the command prompt).

## Priority Boosting After I/Os

Windows NT gives temporary priority boosts upon completion of certain I/O and wait operations so that threads that were waiting on I/O or a kernel object will have more of a chance to run right away and process whatever was being waited on, issue some other I/O or wait request, and go back to sleep.

The amount of boost a thread receives depends on the kind of wait it has just completed. If the thread has finished a long wait for a slow device, it gets a big boost; if the thread had a short wait for a fast device, it gets a smaller boost. Thus, waiting on fast devices such as hard disks or CD-ROMs nets a thread a small boost; waiting on something somewhat slower, such as the network, nets it a larger boost; and waiting on a slow device nets it the largest boost. Boosts are also given when completing a wait on various synchronization objects, such as events or semaphores.

Although it is up to the device driver to specify the priority boost when it completes an I/O request, the values shown in Table 4-21 are the suggested default boost values as defined in \ddk\include\ntddk.h (one of the include files in the Windows NT Device Driver Kit).

Table 4-21 Default Boost Values for Some Devices

| Device or Object | Boost |
| --- | --- |
| Event, semaphore | 1 |
| Disk, CD-ROM, parallel, video | 1 |
| Network, mailslot, named pipe, serial | 2 |
| Keyboard, mouse | 6 |
| Sound | 8 |

As illustrated in Figure 4-21, after the boost is applied, the thread gets to run for one quantum at the elevated priority level. After the thread has completed its quantum, it decays one priority level and then runs another quantum. This cycle continues until the thread's priority level has decayed back to its base priority.

![](images/page_233_image_1.webp)

## Figure 4-21

Life cycle of a thread

Notice that the boosted thread can still be preempted by another thread with a higher priority, but the interrupted thread gets to finish its time slice at the boosted priority level before it decays to the next lower priority.

As noted earlier, these boosts apply only to threads in the dynamic priority range (0 through 15). No matter how large the boost is, the thread will never be boosted beyond level 15 into the real-time priority range. In other words, a priority-14 thread that receives a boost of 5 will go up to priority 15. A priority-15 thread that receives a boost will remain at priority 15.

## Priority Boosts for GUI Threads Entering a Wait State

By default, all threads in processes started in your interactive session have a base priority of 8, the initial priority of a thread in the Normal process priority class. If you look at the current thread priority of a thread waiting for a window message, however, you'll notice the current priority is 14. (To try this, start a copy of Notepad and use PerfMon to examine its current and base priority.) The kernel-mode component of the Win32 subsystem boosts the current priority of threads waiting for user input or window messages to 14 so that when input is available the thread will have a greater chance of running right away—it can process the user input and likely return to a wait state. Unlike the boosts described in the previous section, with this boost, the priority drops immediately back to the base priority of the thread when it finishes its quantum. However, Windows NT doubles the quantum when it grants the priority boost so that when the thread does run, it will run for twice the normal quantum before dropping all the way down to its previous base priority.

![](images/page_234_image_1.webp)

## EXPERIMENT: Watching Priority Boosts and Decays

Using the CPUSTRES tool in the Win32 SDK (\MSTOOLS\BIN\CPUSTRES.EXE), you can watch priority boosts in action. Take the following steps:

Run \MSTOOLS\BIN\CPUSTRES.EXE.

2. Run Performance Monitor. (Select chart view if you're in some other view.)

3. Click on the Chart menu item, and select Options. Change the chart interval to 0.1 (one-tenth) second and the vertical maximum to 15 (because priority values in the dynamic range only go up to 15).

4. Click the + (or press Ctrl-I) to bring up the Add Counters dialog box.

5. Select the Thread object, and then select both Priority Base Priority Current counters. (Hold down the Ctrl button to select the second counter while keeping the selection of the first counter.)

6. Go to the Instance box, and scroll down the list until you see the CPUSTRES process. Select the second thread. (The first thread is the GUI thread.) You should see something like this:

![](images/page_234_image_10.webp)

7. Click the Add button, and then click the Done button.

8. Bring CPUSTRES to the foreground. (Alt-Tab to it, or click on its icon in the taskbar.)

9. You should see the current priority being boosted and then decaying back down to the base priority.

## Priority Boosts for CPU Starvation

Imagine the following situation: you've got a priority-7 thread that's running, preventing a priority-4 thread from ever getting the CPU; however, a priority-11 thread is waiting on some resource that the priority-4 thread has locked. But because the priority-7 thread in the middle is eating up all the CPU time, the priority-4 thread will never run long enough to finish whatever it's doing and release the resource blocking the priority-11 thread.

What does Windows NT do to address this situation? Once a second, the balance set manager (a system thread that exists primarily to perform memory management functions and is described in more detail in Chapter 5) scans the ready queues for any threads that have been in the ready state (that is, have not run) for longer than 300 clock ticks (approximately 3 to 4 seconds, depending on the clock interval). If it finds such a thread, the balance set manager

![](images/page_235_image_4.webp)

## EXPERIMENT: Watching Priority Boosts for CPU Starvation

You can watch this priority boost for CPU starvation using the CPU-STRES tool in the Resource Kit and the Platform SDK by following these steps:

1. Run \MSTOOLS\BIN\CPUSTRES.EXE, and make thread 2 active by clicking on the checkbox labeled "Active" underneath thread 2. Change the activity of thread 2 to Maximum.

2. Run Performance Monitor. (Select chart view if you're in some other view.)

3. Choose Chart from the Options menu. Change the chart interval to 0.1 (one-tenth) second and the vertical maximum to 15 (because priority values in the dynamic range only go up through 15).

4. Click the + (or press Ctrl-I) to bring up the Add Counters dialog box.

5. Select the Thread object, and then select both the Priority Base and the Priority Current counters. (Hold down the Ctrl key to select the second counter while keeping the selection of the first counter.)

6. Go to the Instance box, and scroll down until you see the CPUSTRES process. You should see three threads. Select the second thread. (The first thread is the GUI thread, and the third thread is what the application calls thread 2, which you activated earlier and set to maximum activity.) You should see something like this:

![](images/page_236_image_2.webp)

7. Click Add, and then click Done.

8. Bring CPUSTRES to the foreground. (Alt-Tab to it, or click its icon in the taskbar.)

9. Every 4 seconds, you should see the current priority boosted to 14 and then dropped back to 7, as shown here:

![](images/page_236_image_6.webp)

boosts the thread's priority to 15 and gives it double the normal quantum. Once the 2 quantums are up, the thread's priority decays immediately to its original base priority. If the thread wasn't finished and there is a higher priority thread ready to run, the decayed thread will return to the ready queue, where it again becomes eligible for another boost if it remains there for another 300 clock ticks.

The balance set manager doesn't actually scan all ready threads every time it runs. To minimize the CPU time it uses, it scans only 16 ready threads; if there are more threads at that priority level, it remembers where it left off and picks up again on the next pass. Also, it will boost only 10 threads per pass—if it finds 10 threads meriting this particular boost (which would indicate an unusually busy system), it stops the scan at that point and picks up again on the next pass.

Will this algorithm always solve the priority inversion issue? No—it's not perfect by any means. But over time, CPU-starved threads should get enough CPU time to finish whatever processing they were doing and reenter a wait state.

## Thread Scheduling on Symmetric Multiprocessing Systems

If scheduling access to system processors is based on thread priority, what happens if you're using more than one processor? In summary, Windows NT attempts to schedule the highest priority runnable threads on all available CPUs. However, several factors influence the choice of which CPU a thread will run on. Before I describe the algorithms, I'll need to define a few terms.

## Affinity

Each thread has an affinity mask that specifies the processors on which the thread is allowed to run. The thread affinity mask is inherited from the process affinity mask. By default, all processes (and therefore all threads) begin with an affinity mask that is equal to the set of active processors on the system—in other words, all threads can run on all processors.

Two things can alter that:

A call made by the application to the SetProcessAffinityMask or SetThreadAffinityMask functions.

An imagewide affinity mask specified in the image header. (For more information on the detailed format of Windows NT images, see the article “Portable Executable and Common Object File Format Specification” in the MSDN Library.)

## Ideal and Next Processor

Each thread has two CPU numbers stored in the kernel thread block:

\- Ideal processor, or the preferred processor that this thread should run on

■ Next processor, or the processor on which the thread has been selected to run next (or did run last)

The ideal processor is chosen randomly when a thread is created, based on a seed in the process block. The seed is incremented each time a thread is created so that the ideal processor for each new thread in the process will rotate through the available processors on the system. Windows NT does not change the ideal processor once the thread is created; however, an application can change the ideal processor value for a thread using the SetThreadIdealProcessor function.

## Choosing a Processor for a Ready Thread

When a thread becomes ready to run, Windows NT first tries to schedule the thread to run on an idle processor. If there is a choice of idle processors, preference is given first to the thread's ideal processor, then to the thread's next processor, then to the currently executing processor (that is, the CPU on which the scheduling code is running). If none of these CPUs are idle, Windows NT picks the first available idle processor by scanning the idle processor mask from lowest to highest CPU number.

If all processors are currently busy and a thread becomes ready, Windows NT looks to see whether it can preempt a thread in the running or standby state on one of the CPUs. Which CPU is examined? The first choice is the thread's ideal processor, and the second choice is the thread's next processor. If neither of those CPUs are in the thread's affinity mask, Windows NT selects the first processor in the active processor mask that the thread can run on.

If the processor selected already has a thread selected to run next (waiting in the standby state to be scheduled) and that thread's priority is less than the priority of the thread being readied for execution, the new thread preempts that thread out of the standby state and becomes the next thread for that CPU. If there is no next thread selected to run for that CPU, Windows NT checks whether the priority of the currently running thread is less than the thread being readied for execution. If so, the currently running thread is marked to be preempted and Windows NT queues an interprocessor interrupt to kick off the currently running thread in favor of this new thread.

NOTE Windows NT does not look at the priority of the current and next threads on all the CPUs—just on the one CPU selected as described above. If no thread can be preempted on that one CPU, the new thread is put in the ready queue for its priority level, where it awaits its turn to get scheduled.

## Selecting a Thread to Run on a Specific CPU

In several cases (such as when a thread lowers its priority, changes its affinity, or delays or yields execution), Windows NT must find a new thread to run on the CPU that the currently executing thread was running on. On a single processor system, Windows NT simply picks the first thread in the ready queue, starting with the highest-priority ready queue with at least one thread and working its way down. On a multiprocessor system, however, Windows NT doesn't simply pick the first thread in the ready queue. Instead, it looks for a thread that meets one of the following conditions:

\- Ran last on the specified processor

\- Has its ideal processor set to the specified processor

■ Has been waiting to run for longer than 2 quantums

■ Has a priority greater than or equal to 24

Why does it matter which processor a thread was last running on? As usual, the answer is speed—giving preference to the last processor a thread executed on maximizes the chances that thread data remains in the secondary cache of the processor in question.

## When the Highest-Priority Ready Threads Are Not Running

As explained in the preceding section, on a multiprocessor system, Windows NT doesn't always select the highest-priority thread to run on a given CPU. Thus, a thread with a higher priority than the currently running thread on a given CPU can become ready but might not immediately preempt the current thread.

Another situation in which the highest-priority thread might not preempt the current thread is when a thread's affinity mask is set as a subset of the available CPUs. In that case, the processors to which the thread has affinity are currently running higher-priority threads and the thread must wait for one of those processors—even if another processor is free or running lower-priority threads that it could otherwise preempt. Windows NT will not move a running thread that could run on a different processor from one CPU to second processor to permit a thread with an affinity for the first processor to run on the first processor.

For example, consider this scenario: CPU 0 is running a priority-8 thread that can run on any processor, and CPU 1 is running a priority-4 thread that can run on any processor. A priority-6 thread that can run on only CPU 0 becomes ready. What happens? Windows NT will not move the priority-8 thread from CPU 0 to CPU 1 (preempting the priority-4 thread) so that the priority-6 thread can run.

## Conclusion

In this chapter, we've examined the structure of processes and threads, seen how they are created and destroyed, and looked at how Windows NT decides which threads should run and for how long.

Many references in this chapter are to topics related to memory management. Because threads run inside processes and processes in large part define an address space, the next logical topic is how Windows NT performs virtual and physical memory management—the subjects of Chapter 5.