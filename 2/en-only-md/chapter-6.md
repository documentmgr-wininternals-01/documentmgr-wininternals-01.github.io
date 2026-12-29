# Security

As mentioned in Chapter 1, Microsoft Windows NT provides a comprehensive, configurable set of security services that meets the requirements of the U.S. government Department of Defense C2 level for trusted operating systems. In 1995, two stand-alone configurations of Windows NT Server and Workstation 3.5 were formally certified at the C2 level by the United States National Computer Security Center (NCSC). (See http://www.radium.ncsc.mil/tpep/epl for more details.) In 1996, Windows NT Server and Windows NT Workstation 3.51 in both stand-alone and networked configurations were certified at the F-C2/E3 level by the UK Information Technology Security Evaluation and Certification (ITSEC) board. This evaluation is equivalent to the U.S. C2 evaluation. (For more information on the ITSEC evaluation, see http://www.itsec.gov.uk.) Windows NT 4.0 is currently under evaluation by both the U.S. NCSC and ITSEC.

Here are the security services and their required basic features:

A secure logon facility requires users to identify themselves by entering a unique logon identifier and a password before they are allowed access to the system.

Discretionary access control allows the owner of a resource to determine who can access the resource and what they can do with it. The owner grants rights that permit various kinds of access to a user or to a group of users.

■ Security auditing affords the ability to detect and record security-related events or any attempts to create, access, or delete system resources. Logon identifiers record the identities of all users, making it easier to trace anyone who performs an unauthorized action.

■ Memory protection prevents unauthorized processes from accessing the private virtual memory of another process. In addition, Windows NT guarantees that when a page of physical memory is allocated to a user process, that page will never contain dirty data from another process.

Windows NT meets these requirements through its security subsystem and related components.

To fully understand this chapter, you'll need to be familiar with security terms such as users, groups, domains, security IDs, access control lists, access tokens, user rights, and security auditing. Because this is an internals book, I'm not going to explain these user-visible objects and mechanisms or the Win32 programming interfaces that manage them. Also, because security is one of the areas that is being significantly enhanced and changed in Windows NT 5.0, I've gone into less detail in this chapter than in other chapters in this book.

## Windows NT 5.0

NOTE Windows NT 5.0 extends the security model in several key ways, particularly in distributed systems environments. Briefly, the enhancements include integration with the new Active Directory to provide scalable, flexible account management for large domains, allowing fine-grain access control and delegation of administration; Kerberos version 5 authentication protocol, a mature Internet security standard as the default protocol for network authentication, providing a foundation for authentication interoperability, and authentication using public key certificates; secure channels based on Secure Sockets Layer 3.0; and CryptoAPI version 2.0, delivering industry-standard protocols for data integrity and privacy across public networks. For more information on the security enhancements in Windows NT 5.0, see Chapter 10.

Several existing sources describe Windows NT security in great detail:

For a description of Windows NT security from the user's and administrator's perspective, see the chapters "Working with User and Group Accounts," "Managing User Work Environments," "Managing Shared Resources and Resource Security," and "Monitoring Events" in the Windows NT Server Concepts and Planning Manual (available in the \support\books directory on the Windows NT Server CD-ROM as well as on MSDN Library and TechNet).

The Windows NT Workstation Resource Guide contains an even more in-depth description of Windows NT security, specifically in Chapter 6 (“Security”) and Appendix B (“Security in a Software Development Environment”).

For a detailed description of security from the programmer's perspective, see the security section of the Platform Software Development Kit (SDK) documentation as well as the variety of security programming articles and sample programs on MSDN Library. The kernel-mode interface to security functions (such as SeAccessCheck) is described in the Windows NT Device Driver Kit (DDK) documentation.

The interface between the local server authority server (LSASS) and authentication packages is described in a help file that comes with the Windows NT DDK (\ddk\hlp\lsaauth.hlp).

So without repeating the information in the above sources, in this chapter, I'll focus on describing the internal components involved in providing security on Windows NT.

## Security System Components

Here are some of the components and databases that implement Windows NT security:

■ Security reference monitor (SRM) A component in the Windows NT executive (NTOSKRNL.EXE) that is responsible for performing security access checks on objects, manipulating privileges (user rights), and generating any resulting security audit messages.

■ Local security authority (LSA) server A user-mode process running the image LSASS.EXE that is responsible for the local system security policy (such as which users are allowed to log on to the machine, password policies, the list of privileges granted to users and groups, and the system security auditing settings), user authentication, and sending security audit messages to the Event Log.

■ LSA policy database A database that contains the system security policy settings. This database is stored in the registry under HKEY\_LOCAL\_MACHINE\Security. It includes such information as what domains are trusted to authenticate logon attempts, who has permission to access the system and how (interactive, network, and service logons), who is assigned which privileges, and what kind of security auditing is to be performed.

■ Security accounts manager (SAM) server A set of subroutines responsible for managing the database that contains the usernames and groups defined on the local machine or for a domain (if the system is a domain controller). The SAM runs in the context of the LSASS process.

SAM database A database that contains the defined users and groups, along with their passwords and other attributes. This database is stored in the registry under HKEY\_LOCAL\_MACHINE\SAM.

Default authentication package A dynamic-link library (DLL) named MSV1\_0.DLL that runs in the context of the LSASS process that implements Windows NT authentication. This DLL is responsible for checking whether a given username and password match what is specified in the SAM database, and if they do, returning the information about that user.

\- Logon process A user-mode process running WINLOGON.EXE that is responsible for capturing the username and password, sending them to the LSA for verification, and creating the initial process in the user's session.

■ Network logon service A user-mode service inside the process SERVICES.EXE that responds to network logon requests. Authentication is handled as local logons are, by sending them to the LSASS process for verification.

Figure 6-1 shows the relationships among these components and the databases they manage.

![](images/page_333_image_6.webp)

Figure 6-1 Windows NT security components

![](images/page_334_image_1.webp)

Figure 6-2

Communication between the SRM and the LSA

The SRM, which runs in kernel mode, and the LSA, which runs in user mode, communicate using the local procedure call (LPC) facility described in Chapter 3. During system initialization, the SRM creates a port, named SeRmCommandPort, to which the LSA connects. When the LSA process starts, it creates an LPC port named SeLsaCommandPort. The SRM connects to this port, resulting in the creation of private communication ports. The SRM creates a shared memory section for messages longer than 256 bytes, passing a handle in the connect call. Once the SRM and the LSA connect to each other during system initialization, they no longer listen on their respective connect ports. Therefore, a later user process has no way to connect successfully to either of these ports for malicious purposes—the connect request will never complete. The communication ports used by the SRM and the LSA are unnamed and thus can't be opened by another process.

Figure 6-2 shows the communication paths as they exist after system initialization.

## Protecting Objects

Protecting objects is the essence of discretionary access control and auditing. The objects that can be protected on Windows NT include files, devices, mail-slots, named and anonymous pipes, processes, threads, events, mutexes, semaphores, waitable timers, access tokens, window stations, desktops, network shares, services, registry keys, and printers.

Because system resources that are exported to user mode (and hence require security validation) are implemented as objects, the Windows NT object manager is a key gate at which security access checks are performed. To control who can manipulate an object, the security system must first be sure of each user's identity. This need to guarantee the user's identity is the reason that Windows NT requires authenticated logon before accessing any system resources. When a thread opens a handle to an object, the object manager and the security system use the caller's security identification to determine whether the caller should be given the handle it is requesting.

The following sections examine object protection from two perspectives: controlling which users can access which objects and identifying a user's security information.

## Security Descriptors and Access Control

All securable objects are assigned security descriptors when they are created. A security descriptor controls who has what access to the object. It consists of the following main attributes:

\- Owner SID The owner's security ID$^{1}$

■ Group SID The security ID of the primary group for the object (used only by POSIX)

■ Discretionary access control list (DACL) Specifies who has what access to the object

■ System access control list (SACL) Specifies which operations by which users should be logged in the security audit log

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">1. The format and structure of security IDs are described in the security section of the Platform SDK documentation.</span></small>

Windows NT 5.0 NOTE Windows NT 5.0 offers a new set of Win32 API security functions to manipulate security information for objects. For more information about these functions, see the description of Set/Get-SecurityInfoEx, Set/GetNamedSecurityInfoEx, ConvertSecurityDescriptor-ToAccess, and the new ACTRL\_ACCESS structure in the Platform SDK documentation in MSDN Library.

An access control list (ACL) is made up of an ACL header and zero or more access control entry (ACE) structures. An ACL with zero ACEs is called a null ACL and indicates that no user has access to the object.

In a DACL, each ACE contains a security ID and an access mask. Two types of ACEs can appear in a DACL: access allowed and access denied. As you would expect, the access-allowed ACE grants access to a user, and the access-denied ACE denies the access rights specified in the access mask. The accumulation of access rights granted by individual ACEs forms the set of access rights granted by an ACL. If no DACL is present in a security descriptor, everyone has full access to the object. On the other hand, if the DACL is null (has 0 ACEs), no user has access to the object.

An SACL contains only one type of ACE, called a system audit ACE, which specifies which operations performed on the object by specific users or groups should be audited. (The audit information is stored in the system audit log.) Both successful and unsuccessful attempts can be audited. If the SACL is null, no auditing takes place on the object. (Security auditing is described later in this chapter.)

Figure 6-3 is a simplified picture of a file object and its ACL.

![](images/page_336_image_6.webp)

Figure 6-3

Access control list (ACL)

As shown in Figure 6-3, the first ACE allows DAVEC to read the file. The second ACE allows members of the group TEAM1 to have read and write access, and the third ACE grants all other users (Everyone) execute access.

## Assigning ACLs

To determine which ACL to assign to a new object, the security system applies one of three mutually exclusive rules, in the following order:

1. If a caller explicitly provides a security descriptor when creating the object, the security system applies it to the object.

2. If a caller doesn't supply a security descriptor and the object has a name, the security system looks at the security descriptor in the object directory in which the new object name is stored. Some of the object directory's ACEs might be marked as inheritable$^{2}$, meaning that they should be applied to new objects created in the object directory. If any of these inheritable ACEs are present, the security system forms them into an ACL, which it attaches to the new object. (Separate flags indicate ACEs that should be inherited only by container objects rather than by objects that are not containers.)

3. If neither of the first two cases occurs, the security system retrieves the default ACL from the caller's access token and applies it to the new object. Several subsystems on Windows NT have hard-coded DACLs that they assign on object creation (for example, services, LSA, and SAM objects).

## Determining Access

Two algorithms are used for validating access to an object:

One to determine the maximum access allowed to the object (which can be done with the new Windows NT 5.0 Win32 function GetEffectiveRightsFromAcl).

One to determine whether a specific desired access is allowed (which can be done with the Win32 AccessCheck function and the new Windows NT 5.0 functions AccessCheckByType\* and TrusteeAccessToObject).

<small><span class="docvortex-page-footnote" data-block-type="page_footnote" style="color:#6b7280">2. For a description of ACE inheritance rules, see the Platform SDK documentation.</span></small>

The first algorithm builds a granted-access mask and a denied-access mask by examining the entries in the ACL as follows:

1. If the object has no DACL, the object has no protection and the security system grants all access.

2. If the caller has the take-ownership privilege, the security system grants the write-owner access before examining the DACL.

3. If the caller is the owner of the object, the read-control and write-DACL access rights are granted.

4. For each access-denied ACE that contains a SID that matches one in the caller's access token, the ACE's access mask is added to the denied-access mask.

5. For each access-allowed ACE that contains a SID that matches one in the caller's access token, the ACE's access mask is added to the granted-access mask being computed, unless that access has been denied.

When all the entries in the DACL have been examined, the computed granted-access mask is returned to the caller as the maximum allowed access to the object.

The second algorithm is used to determine whether a specific access request can be granted, based on the caller's access token. Each open function in the Win32 API that deals with securable objects has a parameter that specifies the desired access mask. To determine whether the caller has access, the following steps are performed:

1. If the object has no DACL, the object has no protection and the security system grants the desired access.

2. If the caller has the take-ownership privilege, the security system grants the write-owner access before examining the DACL. The security system grants write-owner access if it was the only access requested.

3. If the caller is the owner of the object, the read-control and write-DACL access rights are granted. If these rights were the only access rights requested, access is granted without examining the DACL.

4. Each ACE in the DACL is examined from first to last. If the SID in the ACE matches an enabled SID (SIDs can be enabled and disabled) in the caller's access token (whether that be the primary SID or a group SID), the ACE is processed. If it is an access-allowed ACE, the rights in the access mask in the ACE are granted; if all the requested access rights have been granted, the access check succeeds. If it is an access-denied ACE and any of the requested access rights are in the denied-access rights, access is denied to the object.

5. If the end of the DACL is reached and some of the requested access rights still haven't been granted, access is denied.

Both access-validation algorithms rely on the fact that access-denied ACEs are placed before access-allowed ACEs. This arrangement is done by convention—the raw Win32 ACL functions allow building an ACL with the ACEs out of order. (The ACL functions added in Windows NT 4.0 automatically place ACEs in the correct order.)

## Windows NT 5.0

NOTE In Windows NT 5.0, the order of ACEs is more complicated because of the introduction of object-specific ACEs and automatic inheritance. Noninherited ACEs go before inherited ACEs. Within the noninherited ACEs and inherited ACEs, the ACEs are placed according to ACE type: access-denied ACEs that apply to the object itself, followed by access-denied ACEs that apply to a subobject of the object, followed by access-allowed ACEs that apply to the object itself, followed by access-allowed ACEs that apply to a subobject of the object. For more information, see the description of the new Windows NT 5.0 Win32 security functions in the Platform SDK reference documentation in MSDN Library.

Because it wouldn't be efficient for the security system to process the DACL every time a process uses a handle, this check takes place only when a handle is opened, not each time the handle is used. Also keep in mind that because kernel-mode code uses pointers rather than handles to access objects, the access check is not performed when the operating system uses objects. In other words, the Windows NT executive “trusts” itself in a security sense.

Once a process successfully opens a handle, the security system can't revoke the access rights that have been granted, even if the object's DACL changes. This capability would require a complete security check each time a handle is used rather than only when the handle is originally created. Storing granted access rights directly in handles improves performance significantly, especially for objects with long DACLs attached.

## Access Tokens and Impersonation

An access token is the data structure that contains the security identification of a process or a thread: its security ID (SID), the list of groups that the user is a member of, and the list of privileges that are enabled and disabled. Because access tokens are exported to user mode, a number of Win32 functions create and manipulate them. (See the Platform SDK reference documentation for details about the Win32 functions that relate to access tokens.) Internally, the kernel-mode access-token structure is an object the object manager allocates that the executive process block or the thread block points to. You can examine access-token objects with the Pview utility and the kernel debugger, as demonstrated in experiments later in this section.

Each process has a primary access token that it inherits from its creating process. At logon, the LSASS process verifies that the username and password match the information stored in the SAM. If they do, it returns an access token to WinLogon, which then assigns that access token to the initial process in the user's session. (You'll find more information on the logon process and security in the section "Logon" on page 321.) Further processes created in the user's session inherit this access token. You can also generate an access token by using the Win32 LogonUser function. You can then use this access token to create a process with a specific access token by using the Win32 CreateProcess-AsUser function.

Individual threads can also have their own access tokens—if they are impersonating a client. This capability allows threads to have a different access token than that of the process. For example, server processes typically impersonate client processes so that a server process (which is likely running with administrative rights) can perform operations on behalf of the client using the client's security profile rather than its own. A client process can limit the level of impersonation that a server process can perform by specifying a security quality of service (SQOS) when connecting to the server. For examples of the variations of impersonation that are possible, see the SECURITY\_ANONYMOUS, SECURITY\_IDENTIFICATION, and SECURITY\_IMPERSONATION flags that can be specified with the Win32 CreateFile function.

By default, a thread doesn't have its own access token unless it requests one using the Win32 ImpersonateSelf function, which clones the process primary access token and assigns it to the thread. Once a thread has its own access token; it can use one of the four Win32 impersonation functions to take on the security token of a client on whose behalf the thread is about to operate. These functions are ImpersonateNamedPipeClient, RpcImpersonateClient, DdeImpersonateClient, and ImpersonateLoggedOnUser. If the security support provider interface is being used, the ImpersonateSecurityContext function is another way to impersonate a client access token. For details about the interfaces to these functions, see the Platform SDK reference documentation as well as the technical articles explaining how to apply them, both in MSDN Library.

Figure 6-4 illustrates the basic process and thread security structures. In the figure, notice that the process object and the thread objects have security descriptors, as do the access-token objects themselves. Also in this figure, thread 2 has an impersonation token. (Thread 1 defaults to the process access token.)

![](images/page_341_image_3.webp)

Figure 6-4

Process and thread security structures

The following experiments demonstrate how to view process access tokens, security descriptions, and security descriptors for access tokens.

![](images/page_342_image_1.webp)

## EXPERIMENT: Viewing Process and Thread Security Information

You can view process and thread security descriptors and access tokens with the Windows NT Resource Kit Process Explode utility, PVIEW.EXE (not to be confused with PVIEW.EXE in the Platform SDK and Visual C++, which is a different utility). The numbering of the six buttons in the Security and Token sections of the Pview utility match up with the process and thread security structures shown in Figure 6-4.

![](images/page_342_image_4.webp)

<table><tr><td>Base Priority</td><td colspan="2">Times</td></tr><tr><td>Normal</td><td>E</td><td>6:12:46.750</td></tr><tr><td>High</td><td>K</td><td>0:16:23.093</td></tr><tr><td>Idle</td><td>U</td><td>0:06:15.906</td></tr></table>

| TotalImageCor | 10020 Kb |
| --- | --- |
| NoAccess | 0 Kb |
| ReadOnly | 3616 Kb |
| ReadWrite | 288 Kb |
| WriteCopy | 72 Kb |
| Execute | 6044 Kb |
| Mapped Commit | 7820 Kb |
| NoAccess | 0 Kb |
| ReadOnly | 944 Kb |
| ReadWrite | 6004 Kb |
| WriteCopy | 0 Kb |
| Execute | 872 Kb |

| Private Commit | 2392 Kb |
| --- | --- |
| NoAccess | 0 Kb |
| ReadOnly | 4 Kb |
| ReadWrite | 2348 Kb |
| WriteCopy | 0 Kb |
| Execute | 40 Kb |

<table><tr><td colspan="2">Refresh Time 3:13:30.906</td></tr><tr><td colspan="2">Vm Counts</td></tr><tr><td>Peak Vsize</td><td>130384 Kb</td></tr><tr><td>Vsize</td><td>123652 Kb</td></tr><tr><td>Fault Count</td><td>79273</td></tr><tr><td>Peak WS</td><td>5372 Kb</td></tr><tr><td>WS</td><td>3520 Kb</td></tr><tr><td>Peak PF</td><td>4072 Kb</td></tr><tr><td>PF</td><td>3076 Kb</td></tr><tr><td>Private Pg</td><td>3076 Kb</td></tr><tr><td>Peak Paged</td><td>47 Kb</td></tr><tr><td>Paged</td><td>42 Kb</td></tr><tr><td>Peak Non</td><td>7 Kb</td></tr><tr><td>NonPaged</td><td>6 Kb</td></tr></table>

In this example, buttons 4 (security descriptor for thread token) and 6 (thread access token) are grayed out (disabled) because the currently selected thread (number 119) has no thread-specific access token.

![](images/page_343_image_1.webp)

## EXPERIMENT: Viewing Access Tokens with the Kernel Debugger

The kernel debugger !tokenfields command displays the format of an internal access-token object. Although this structure differs from the user-mode access-token structure returned by Win32 API security functions, the fields are similar. For further information on access tokens, see the description in the Platform SDK documentation.

The following output is from the kernel debugger's !tokenfields command:

```asm
kd> !tokenfields
TOKEN structure offsets:
    TokenSource:          0x0
    AuthenticationId:      0x18
    ExpirationTime:       0x20
    ModifiedId:           0x28
    UserAndGroupCount:     0x30
    PrivilegeCount:        0x34
    VariableLength:       0x38
    DynamicCharged:       0x3c
    DynamicAvailable:       0x40
    DefaultOwnerIndex:     0x44
    DefaultDacl:         0x58
    TokenType:            0x5c
    ImpersonationLevel:   0x60
    TokenFlags:            0x64
    TokenInUse:           0x65
    ProxyData:            0x68
    AuditData:            0x6c
    VariablePart:        0x70
```

You can examine the access token for a process with the !token command. You'll find the address of the token in the output of the !process command, as shown here:

```txt
kd> !process 6b
Searching for Process with Cid == 6b
PROCESS ffb96960  Cid: 006b     Peb: 7ffdf000   ParentCid: 0028
    DirBase: 006c4000   ObjectTable: ffbb2c68   TableSize:  30.
    Image: atsvc.exe
    VadRoot ffbb60c8 Clone 0 Private 84. Modified 99. Locked 0.
    FFB96B1C MutantState Signalled OwningThread 0
    Token                          e198fbf0

    :
```

```txt
kd> !token e198fbf0
TOKEN e198fbf0 Flags: 1 Source *SYSTEM* AuthentId (0, 3e7)
    Type:                      Primary (IN USE)
    Token ID:                    26f1
    Modified ID:                (0, 13a9)
    SidCount:                   3
    Sids:                        e198fd50
    PrivilegeCount:        20
    Privileges:            e198fc60
```

Many system processes run under a special access token named SYSTEM. This account is not the same as the Administrators account in the SAM, although it does have similar privileges. Figure 6-5 shows the contents of the SYSTEM access token using the Windows NT Resource Kit Process Explode utility (\NTRESKIT\PVIEW.EXE).

![](images/page_344_image_3.webp)

## Figure 6-5

SYSTEM access token

A process running under the SYSTEM access token has several restrictions. For example, it doesn't have domain credentials, which means it has limited or no access to network resources. Also, it can't share objects with other non-SYSTEM user processes unless it creates them using either a DACL, which allows a user or group of users access to the object, or a NULL DACL, which allows everyone access. For more information about security for Windows NT service processes, see the Platform SDK documentation section "About Services."

## Security Auditing

The object manager can generate audit events as a result of an access check, and Win32 functions available to user applications can generate them directly. Kernel-mode code is always allowed to generate an audit event. Processes that call audit system services, however, must have the SeAuditPrivilege privilege to successfully generate an audit record. This requirement prevents a malicious user-mode program from flooding the Security Log.

The audit policy of the local system controls the decision to audit a particular type of security event. The audit policy, called the local security policy, is one part of the security policy the LSA maintains on the local system. The LSA sends messages to the SRM to inform it of the auditing policy at system initialization time and when the policy changes. The LSA is responsible for receiving audit records from the SRM, editing them, and sending the records to the Event Log. The LSA (instead of the SRM) sends these records because it adds pertinent details, such as the information needed to more completely identify the process that is being audited.

The SRM sends these audit events via its LPC connection to the LSA. The Event Logger then writes the audit event to a Security Log. In addition to audit events passed by the SRM, both the LSA and the SAM generate audit records that the LSA sends directly to the Event Logger. Figure 6-6 depicts this overall flow.

![](images/page_345_image_5.webp)

Figure 6-6

Flow of security audit records

Audit records are put on a queue to be sent to the LSA as they are received—they are not submitted in batches. The audit records are moved from the SRM to the security subsystem in one of two ways. If the audit record is small (less than the maximum LPC message size), it is sent as an LPC message. The audit records are copied from the address space of the SRM to the address space of the LSASS process. If the audit record is large, the SRM uses shared memory to make the message available to LSASS and simply passes a pointer in an LPC message.

## Logon

Logon occurs through the interaction of the logon process (WinLogon), the LSA, one or more authentication packages, and the SAM. Authentication packages are DLLs that perform authentication checks. MSV1\_0 is the Windows NT authentication package for interactive logon.

WinLogon is a trusted process responsible for managing security-related user interactions. It coordinates logon, starts the user's shell at logon, handles logoff, and manages various other operations relevant to security, including entering passwords at logon, changing passwords, and locking and unlocking the workstation. The WinLogon process must ensure that operations relevant to security are not visible to any other active processes. For example, WinLogon guarantees that an untrusted process can't get control of the desktop during one of these operations and thus gain access to the password.

WinLogon is the only process that intercepts logon requests from the keyboard. It makes calls to the LSA to authenticate the user attempting to log on. If the user is authenticated, the logon process activates a logon shell on behalf of that user. The interaction between the components involved in logon is illustrated in Figure 6-7.

![](images/page_346_image_6.webp)

Figure 6-7

Components involved in logon

As mentioned in Chapter 2, the identification and authentication aspects of the logon process are implemented in a replaceable DLL named GINA (Graphical Identification and Authentication). The standard Windows NT GINA DLL, MSGINA.DLL, implements the default Windows NT logon interface. However, developers can provide their own GINA DLL to implement other identification and authentication mechanisms in place of the standard Windows NT user name/password method. In addition, WinLogon can load additional network provider DLLs that need to perform secondary authentication. This capability allows multiple network providers to gather identification and authentication information all at one time during normal logon. For more information on GINA, see the documentation in MSDN Library.

## WinLogon Initialization

During system initialization, before any user applications are active, WinLogon performs certain steps to ensure that it controls the workstation once the system is ready for the user:

\- Creates and opens a window station to represent the keyboard, mouse, and monitor. WinLogon creates a security descriptor for the station that has one and only one ACE containing only the WinLogon SID. This unique security descriptor ensures that no other process can access the workstation unless explicitly allowed by WinLogon.

Creates and opens three desktops: an application desktop, a WinLogon desktop, and a screen saver desktop. The security on the WinLogon desktop is created so that only WinLogon can access that desktop. The other two desktops allow both WinLogon and users to access them. This arrangement means that any time the WinLogon desktop is active, no other process has access to any active code or data associated with the desktop. Windows NT uses this feature to protect the secure operations that involve passwords and locking and unlocking the desktop.

■ Establishes an LPC connection with the LSA. This connection will be used for exchanging information during logon, logoff, and password operations and is made by calling LsaRegisterLogonProcess.

\- Calls LsaLookupAuthenticationPackage to get an association ID for MSV1\_0, which will be used for authentication operations when a logon is attempted.

WinLogon then performs certain Windows operations to set up the window environment:

■ Initializes and registers a window class data structure that associates a WinLogon procedure with the window it subsequently creates.

\- Registers the secure attention sequence (SAS) hot-key sequence associating it with the window just created, guaranteeing that WinLogon's window procedure is called whenever the user enters the SAS. This measure prevents Trojan horse programs from gaining control of the screen when the SAS is entered.

\- Registers the window so that the procedure associated with this window gets called if a user logs off or if the screen saver times out. The Win32 subsystem checks to verify that the process requesting notification is the WinLogon process.

Once the WinLogon desktop is created during initialization, it becomes the active desktop. When the WinLogon desktop is active, it is always locked. WinLogon unlocks it only to switch to the application desktop or to the screen saver desktop. (Only the WinLogon process can lock or unlock a desktop.)

## User Logon Steps

Logon begins when a user presses the SAS (Ctrl-Alt-Delete). After the SAS is pressed, WinLogon switches to the secure desktop and prompts for username and password. WinLogon also creates a unique local group for this user that it assigns to this instance of the desktop (keyboard, screen, and mouse). WinLogon passes this group to the LSA as part of the LsaLogonUser call. If the user is successfully logged on, this group will be included in the logon process token—a step that protects access to the desktop. For example, another user logging on to the same account but on a different system will be unable to write to the first user's desktop because this second user won't be in the first user's group.

When the username and password have been entered, WinLogon calls the LSA, passing the logon information and specifying which package is to receive them for authentication (as mentioned earlier, MSV1\_0 implements Windows NT authentication; all the authentication packages on the system are defined in the registry at HKLM\System\CurrentControlSet\Control\Lsa). The LSA calls the authentication package based on this information, passing the logon information through.

The MSV1\_0 authorization package takes the username and password information and sends a request to the SAM to retrieve the account information, including the password, the groups to which the user belongs, and any account restrictions. MSV1\_0 first checks the account restrictions, such as hours or type of accesses allowed. If the user can't log on because of the restrictions in the SAM database, the logon call fails and MSV1\_0 returns a failure status to the LSA.

MSV1\_0 then compares the password and username to that stored by SAM. If the information matches, MSV1\_0 generates a unique identifier for the logon session (called a logon user ID, or LUID) and creates the logon session by calling the LSA associating this unique identifier with the session, passing the information needed to ultimately create an access token for the user. (Recall that an access token includes the user's SID; group SIDs; and user profile information, such as home directory.)

Then, the LSA looks in the local policy database for this user's allowed access—interactive, network, or service process. If the requested logon doesn't match the allowed access, the logon attempt will be terminated. The LSA deletes the newly created logon session by cleaning up any of its data structures and then returns failure to WinLogon, which in turn displays an appropriate message to the user. If the requested access is allowed, the LSA adds any additional security IDs (such as Everyone, Interactive, and the like). It then checks its policy database for any granted privileges for all the IDs for this user and adds these privileges to the user's access token.

When the LSA has accumulated all the necessary information, it calls the executive to create the access token. The executive creates a primary access token for an interactive or a service logon and an impersonation token for a network logon. After the access token is successfully created, the LSA duplicates the token, creating a handle that can be passed to WinLogon, and closes its own handle. If necessary, the logon operation is audited. At this point, the LSA returns success to WinLogon along with a handle to the access token, the LUID for the logon session, and the profile information, if any, that was returned by MSV1\_0.

## Conclusion

Windows NT provides an extensive array of security functions that meet the key requirements of both government agencies and commercial installations. In this chapter, we've taken a brief tour behind the scenes of the internal components behind these security features. As mentioned, the Platform SDK and Windows NT Resource Kit describe Windows NT security from the programmer's and system administrator's points of view in great detail.

In the next chapter, we'll look at the last major executive component considered in this book: the I/O system.
