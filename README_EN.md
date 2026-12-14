# TPS Readsdo Monitor (Real-Time Equipment Telemetry & Closed-Loop Auto-Recovery System)

[繁體中文](README.md) | **English**

A lightweight automated telemetry and closed-loop control utility designed for web-based equipment monitoring interfaces. Encapsulated in an object-oriented class (`TpsReadsdoMonitor`), the system intercepts low-level `XMLHttpRequest` packets to extract dual-channel CAN telemetry values in real time and executes cooldown-protected, retry-limited recovery actions via a Finite State Machine (FSM).

---

## 1. Background & Problem Statement

During extended equipment operation or automated testing workflows, web-based telemetry dashboards typically face three practical challenges:

* **Manual Monitoring & Response Latency**: When specific CAN channels (`MCP-` and `MCP+`) simultaneously drop below the safety threshold (`2000`), relying on operators to manually click the recovery trigger (`#sendNow`) introduces latency that can impact equipment utilization.
* **Risk of Rapid Repeated Triggers Without Interlock**: Naive threshold-checking scripts may continuously fire trigger commands while hardware voltage is still ramping up or during persistent faults, causing unnecessary hardware stress or state instability.
* **Difficulty Verifying Long-Cycle Timing**: Because the control logic enforces a 5-second short cooldown and a 10-minute long-rest lock, validating the full lifecycle against the real-time system clock takes over 10 minutes per run, slowing down regression testing.

This project addresses both operational safety and testability through Finite State Machine interlocks and a Time Injection verification architecture.

---

## 2. System Architecture & Data Pipeline

The system follows an event-driven architecture with strict separation of concerns. Each incoming target packet flows through five sequential stages:

1. **Low-Level Packet Interception (`start()`)**: Backs up and wraps the browser's native `XMLHttpRequest.prototype.open` method to filter HTTP `200` responses matching the `readsdo?` endpoint.
2. **Data Sanitization & Key-Value Mapping (`extractValues()`)**: Validates the JSON array structure, safely converts invalid error strings (such as `ERR`) into `NaN`, and transforms the array into a key-value lookup table (`Map`) to retrieve target channel values in $O(1)$ constant time.
3. **Finite State Machine Decision-Making (`evaluate()`)**: Evaluates the lock flag (`isEventLocked`), elapsed cooldown duration, and threshold conditions to transition cleanly among Normal Monitoring, Short Cooldown Waiting, and Long-Rest Locked states.
4. **Controlled Action Execution (`triggerAction()`)**: Verifies that the target DOM element exists and is enabled before dispatching a click event, returning a boolean status so the state machine only increments the retry counter upon confirmed execution.
5. **Lifecycle Management (`stop()`)**: Restores the original `XMLHttpRequest.prototype.open` reference upon teardown, preventing duplicate listeners during repeated script deployments.

---

## 3. Core Class & Parameter Specifications

When instantiating `TpsReadsdoMonitor`, pass a custom configuration object to override any of the default parameters below:

| Parameter | Default | Unit / Type | Description |
| :--- | :--- | :--- | :--- |
| `threshold` | `2000` | Number | Dual-channel trigger threshold (both `mcpNeg` and `mcpPos` must be below this value) |
| `cooldownMs` | `5000` | Milliseconds (ms) | Hardware settling wait time after a single trigger (short cooldown) |
| `maxAutoClicks` | `3` | Number | Maximum consecutive auto-triggers allowed within a single cycle |
| `eventResetMs` | `600000` | Milliseconds (ms) | Long-rest lock duration after reaching max triggers (default: 10 minutes) |
| `canIdMcpNeg` | `"5120011406"` | String | CAN identifier corresponding to the `MCP-` channel |
| `canIdMcpPos` | `"4E20011406"` | String | CAN identifier corresponding to the `MCP+` channel |
| `targetSelector` | `"#sendNow"` | String | CSS selector of the UI button used to dispatch the recovery command |

---

## 4. Quick Start & Usage

### Basic Initialization (Default Parameters)

Open the browser Developer Tools (`F12` -> `Console`) on the target monitoring page, load `TpsReadsdoMonitor.js`, and run the following snippet:

```javascript
window._tpsMonitor?.stop();
window._tpsMonitor = new TpsReadsdoMonitor();
window._tpsMonitor.start();
```

### Custom Threshold & Cooldown Initialization

To adapt the monitor for equipment with different operating limits, pass a configuration object during instantiation:

```javascript
window._tpsMonitor?.stop();
window._tpsMonitor = new TpsReadsdoMonitor({
	threshold: 1850,
	cooldownMs: 3000,
	maxAutoClicks: 3
});
window._tpsMonitor.start();
```

### Manual Stop & Environment Restoration

```javascript
window._tpsMonitor?.stop();
```

---

## 5. Time Injection & Boundary Test Verification

To ensure the state machine avoids off-by-one errors at critical numeric and timing boundaries, system time is decoupled via a default parameter in `evaluate(data, now = Date.now())`. Combined with method mocking to isolate DOM side effects, the test suite validates all seven boundary scenarios in under 1 millisecond:

| Test ID | Scenario & Boundary Design | Input Data & Virtual Time (`now`) | Expected Cumulative Clicks | Expected State Machine Outcome |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | **Invalid Data Guard** (contains `"ERR"` string) | `VAL: "ERR"` and `"1500"`, `t = 1000` | `0` | Safely skipped after `NaN` conversion; no action triggered |
| **TC-02** | **Threshold Boundary** (exact match at 2000) | `mcpNeg = 2000, mcpPos = 2000`, `t = 2000` | `0` | Not strictly below threshold; remains in normal monitoring |
| **TC-03** | **Boolean Logic Boundary** (single channel low) | `mcpNeg = 1999, mcpPos = 2000`, `t = 3000` | `0` | Dual-channel `&&` condition unsatisfied; no action triggered |
| **TC-04** | **Initial Trigger Boundary** (both below 2000) | `mcpNeg = 1999, mcpPos = 1999`, `t = 10000` | `1` | Executes 1st trigger and records timestamp |
| **TC-05** | **Short Cooldown Boundary** (4999 ms vs. 5000 ms) | Send at `t = 14999`, then at `t = 15000` | `2` | Blocked at `14999` ms; released at `15000` ms after full 5000 ms |
| **TC-06** | **Max-Trigger Lock Boundary** (3rd trigger lock) | 3rd trigger at `t = 20000`; test at `t = 30000` | `3` | `isEventLocked` set to `true`; subsequent requests blocked |
| **TC-07** | **Long-Rest Release Boundary** (599999 ms vs. 600000 ms) | Test at `t = 619999`, then at `t = 620000` | `4` | Remains locked at `619999` ms; unlocks on time at `620000` ms |

Execute the boundary test runner (`TpsReadsdoMonitor.test.js`) in the Console to verify all assertions:

```javascript
runBoundaryTests(TpsReadsdoMonitor);
```

---

## 6. Project Directory Structure

```text
tps-readsdo-monitor/
├── README.md
├── README_EN.md
├── src/
│   └── TpsReadsdoMonitor.js
└── tests/
    └── TpsReadsdoMonitor.test.js
```