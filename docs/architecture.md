# Engineering diagrams

Each Mermaid definition has a ready-to-view vector drawing in `docs/diagrams`. The dashboard’s System guide displays those drawings offline.

## System block diagram

```mermaid
flowchart TD
    S["Tank simulator"] --> V["Validate and normalize telemetry"]
    E["ESP32 and ultrasonic sensor"] --> A["Authenticate device"]
    A --> V
    V --> M["Source-specific state and alerts"]
    M --> D[("SQLite")]
    D --> H["History API"]
    M --> L["Live SSE snapshots"]
    H --> U["React dashboard"]
    L --> U
    U --> W["Warden session check"]
    W --> C["Simulation controls"]
    C --> S
    W --> P["Source settings and acknowledgement"]
    P --> M
```

## Hardware integration diagram

```mermaid
flowchart TD
    U["US-100 distance sensor"] --> E["ESP32 DevKitC"]
    F["Optional dry run-proof contact"] --> E
    E --> W["Wi-Fi network"]
    W --> B["Express telemetry API"]
    B --> D[("SQLite")]
    B --> R["React dashboard"]
    E -.-> J["Future control jumper, open"]
    J -.-> T["MOSFET and protected relay coil"]
    T -.-> K["Rated motor starter or contactor interface"]
    K -.-> P["Hostel pump"]
```

## Pump-control flowchart

```mermaid
flowchart TD
    S["Evaluate simulated pump"] --> F{"Fresh reading?"}
    F -->|No| X["Command Stop and inhibit restart"]
    F -->|Yes| H{"At or above high cutoff?"}
    H -->|Yes| X
    H -->|No| M{"Automatic mode?"}
    M -->|No| U["Use warden request"]
    M -->|Yes| A{"At or below start?"}
    A -->|Yes| R["Command Run"]
    A -->|No| B{"At or above stop?"}
    B -->|Yes| X
    B -->|No| K["Keep previous command"]
    U --> O["Compare command and feedback"]
    R --> O
    K --> O
    X --> O
    O --> Z["Log events, alerts and net spill"]
```

The control flow applies to the simulator. The hardware source ingests measurements and reported feedback. A production pump installation needs a separately designed local control and protection system.
