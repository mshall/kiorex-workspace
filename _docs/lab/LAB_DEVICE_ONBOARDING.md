# Connecting a real analyzer to Kiorly Lab: what we need from each vendor

For the founder and the lab's go-live lead. The decision record is ADR-106.

Today no real analyzer is connected. Every protocol has only been tested against simulators. The switch `lab.device_gateway` stays OFF until the steps below are done for each analyzer model.

## How it works
A small program, the **Lab Device Gateway**, runs on a PC inside the lab's network. Each analyzer sends its results to that PC. The PC:
- stores each result encrypted;
- confirms receipt to the analyzer;
- sends the result to Kiorly Lab over the internet, outbound only (the cloud never connects into the lab).

If the internet line is down, results wait on the PC and are sent when it returns.

Analyzers that ask for their work list get each sample's tests by barcode from the PC, even offline. Each result arrives in Kiorly Lab as **preliminary**. A technologist must validate it, and a doctor signs and releases the report as usual.

## What to request from each analyzer vendor (one set per model)

| # | Item | Why we need it |
|---|---|---|
| 1 | **LIS interface specification** (the "host interface manual") for the exact model and software version | It tells us which protocol and options the analyzer really uses. Without it nothing is claimed. |
| 2 | **Protocol and transport**: ASTM E1381/E1394, or HL7 v2.x (version), or result files (CSV/XML), or POCT1-A; and TCP (which side connects, IP and port) or RS-232 serial (baud, data bits, parity, stop bits, flow control) or a shared folder | To configure the device in Lab admin, *Devices > Connection and mapping*. |
| 3 | **ASTM details**: low-level framing (ENQ/STX/ETX/EOT) or bare records, maximum frame size, and the field positions of the sample barcode, test code, value, unit, flag and result status | ASTM has many dialects. |
| 4 | **HL7 details**: message types sent (ORU^R01) and accepted (OML^O21, QBP^Q11, or the older QRY/ORM); acknowledgement mode; character set; segment fields for barcode, test, value, unit and status | Some analyzers only accept orders one way. |
| 5 | **Host query support**: does the analyzer ask for orders by barcode (ASTM Q record or HL7 QBP)? Or must orders be pushed (OML^O21)? Or neither? | It decides between *The analyzer asks by barcode*, *The gateway sends orders*, or results only. |
| 6 | **Complete test-code list**: every code the analyzer sends, with its name, **unit**, and **measuring range** (lowest and highest measurable value) | Entered as the per-device mapping. A code that is not mapped, a different unit, or a value outside the range is held for a person and never posted. |
| 7 | **QC messages**: how control results are marked (level, lot) | So control results reach QC, not patients. |
| 8 | **Sample result messages from a test run**, sanitised (no real patient data), including one rerun, one error flag and one QC result | These become test fixtures before go-live. |
| 9 | **File export layout** (file-only analyzers): column names or XML element names, delimiter, decimal separator, date format, and the folder it writes to | Configured to the documented generic layout, or added with a fixture. |
| 10 | **Credentials, if the analyzer or its middleware needs any** | We never store the secret in Kiorly. The lab IT person keeps it on the gateway PC. Kiorly only records a reference such as `env://LAB_ANALYZER_1_PASSWORD`. |
| 11 | **Network requirements**: fixed IP of the analyzer, ports, firewall rules, whether it must reach anything outside the lab | The gateway binds only to the analyzer network. |
| 12 | **Vendor contact for the validation day**, and permission to connect a third-party LIS (warranty or service-contract terms) | Some service contracts restrict LIS connections. |

## What the lab provides
- **A PC or small server on the lab network.** It runs the gateway: Windows or Linux, always on, with a UPS if possible.
- **Network access:**
  - the PC must reach the analyzer;
  - the PC must reach the Lab API over HTTPS;
  - no inbound internet access is needed.
- **A lab IT contact.** They install the gateway and enter the enrolment code. They also keep the queue key and any device credentials in the PC's key store, never in a file shared by email.

## Go-live steps per analyzer model
1. **Register the model.** Collect items 1 to 12, then add the model in *Devices > Device registry*. It starts as *simulated only*.
2. **Set up the analyzer in Lab admin.** In *Connection and mapping*: protocol, transport, address or port, framing, host query mode, a credential **reference** if needed, and the full test-code mapping with units and measuring ranges.
3. **Install and enrol the gateway.** Install the gateway on the lab PC. Enrol it with a one-time code from *Devices > Gateways*.
4. **Validate at a pilot lab.** Run, with the vendor present:
   - every test code;
   - one QC level per test;
   - a rerun;
   - a value outside the measuring range;
   - an unknown code;
   - the internet line unplugged for a few minutes, then reconnected.

   Compare each result on the analyzer screen with Kiorly Lab, value by value and unit by unit.
5. **Record the evidence.** Write a signed validation record. Raise the model to *hardware validated* in the registry with that evidence. The status cannot be raised without it.
6. **Switch on.** The founder approves, and the switch `lab.device_gateway` is turned on for that lab only.

## What is ready today
- **Protocol software and simulators** for ASTM, HL7 (results, host query and order push), result files (CSV and XML), and POCT1-A. POCT1-A is optional and simulator-tested only.
- **Lab admin screens** for registration and mapping.
- **The hold-for-a-person queue.**
- **The end-to-end path**, tested on a private synthetic stack: order, analyzer, result, validation, release, then to the Clinic and Kiorex.

## What is not ready
- **No vendor's specification has been received.**
- **No analyzer has been connected.**
- **There is no signed installer or Windows service for the gateway yet.**
