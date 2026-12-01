# Flows

## Trip lifecycle

```mermaid
flowchart TD
  B(["Booked"]) -->|for now| searching
  B -->|for later| scheduled
  scheduled -->|90 min before pickup| searching
  searching -->|first driver accepts| accepted
  searching -->|no driver in time| expired([expired])
  accepted -->|Arrived, within 3 km| at_pickup
  at_pickup -->|Loaded: within 3 km,<br/>photo, temperature| on_road
  on_road -->|Delivered: within 3 km,<br/>photo, temperature, cash| delivered([delivered])
  accepted -.->|driver drops it| back["back to searching"]
  at_pickup -.->|driver drops it| back
  X["Any open trip"] -->|shipper until loaded,<br/>team at any time| cancelled([cancelled])
```

Statuses: `scheduled`, `searching`, `accepted`, `at_pickup`, `on_road` are open; `delivered`, `expired`, `cancelled` are final. A load for now expires after 10 minutes without a driver; a load booked for later keeps searching until its pickup time. A dropped trip goes back to `searching` and is offered again, also to the drivers who saw it first. Blocking a shipper cancels their loads that are still waiting for a truck.

## Booking to delivery

```mermaid
sequenceDiagram
  autonumber
  participant S as Shipper app
  participant API as Server
  participant D as Driver app
  participant SMS as Twilio
  S->>API: POST /quote (pickup, drop-off, temperature)
  API->>API: road route (OSRM), price from settings
  API-->>S: distance, time, price
  S->>API: POST /trips (load, payment method)
  API-->>S: trip, status searching
  loop every 3 s
    API->>API: nearest 5 eligible online drivers
    API-->>D: live event: offer
  end
  D->>API: GET /offer
  D->>API: POST /trips/:id/accept
  API->>API: conditional update, first accept wins
  API->>SMS: "Driver X (plate) is on the way" + tracking link
  API-->>S: live event: trip
  loop while driving
    D->>API: POST /location (GPS)
    API-->>S: live event: location
  end
  D->>API: POST /arrived (geofence 3 km)
  D->>API: POST /loaded (photo, temperature)
  D->>API: POST /delivered (photo, temperature, cash collected)
  API->>SMS: "Delivered" + receipt link
  API-->>S: live event: trip (receipt ready)
```

## Sign-in with a text message (shippers and drivers)

```mermaid
sequenceDiagram
  autonumber
  participant P as Phone app
  participant API as Server
  participant SMS as Twilio
  P->>API: POST /code {phone}
  API->>API: limits: 1 per 45 s, 6 per hour, 10 per day per phone, 10 per hour per address
  API->>API: store HMAC of a random 6-digit code, 5 min
  API->>SMS: "123456 is your Frostride code"
  P->>API: POST /verify {phone, code}
  alt known number
    API-->>P: Set-Cookie session (HttpOnly, Secure, SameSite=Strict)
  else new number
    API-->>P: signed sign-up token (30 min)
    P->>API: POST /signup {token, company or driver details}
    API-->>P: Set-Cookie session
  end
  Note over API: 5 wrong codes lock that code
```

## Driver onboarding

```mermaid
sequenceDiagram
  autonumber
  participant D as Driver app
  participant API as Server
  participant A as Admin panel
  participant SMS as Twilio
  D->>API: sign up: name, plate, pallets, license photo, truck license photo
  API-->>A: live event: drivers (waiting for review)
  A->>API: GET /drivers/:id (documents through signed links)
  alt documents fine
    A->>API: POST /review approve
    API->>SMS: "Your documents are approved"
    API-->>D: live event: me (can go online)
  else something missing
    A->>API: POST /review reject + note
    API->>SMS: note to the driver
  end
  opt later
    A->>API: suspend (signs the driver out everywhere) / lift suspension
    A->>API: create sensor key for the truck
  end
```

## Dispatch decision for one load

```mermaid
flowchart TD
  T[Load is searching] --> X{Out of time?<br/>10 min, or the pickup time<br/>for a load booked for later}
  X -->|yes| E[Mark expired, text shipper]
  X -->|no| O{An offer still open?}
  O -->|yes| W[Wait]
  O -->|no| C[Candidates: approved, online, GPS in last 2 min,<br/>no active trip, no open offer elsewhere,<br/>truck holds the pallets, within 80 km,<br/>has not answered this load, not offered in the last minute]
  C --> N{Any?}
  N -->|no| W
  N -->|yes| B[Offer to the nearest 5 for 20 s]
  B --> W
```

## Money for one driver week

```mermaid
flowchart LR
  E[Earnings: sum of driver pay<br/>for trips delivered Sat to Fri] --> NET
  C[Cash collected from shippers<br/>on cash trips] --> NET
  NET{Earnings minus cash} -->|positive| P[Frostride pays the driver]
  NET -->|negative| O[Driver owes Frostride the difference]
  P & O --> M[Team marks the week settled<br/>in the admin panel]
```

## Shipper app screens

```mermaid
flowchart LR
  S[Sign in<br/>phone number and a texted code] --> B[Book<br/>pickup, drop-off, load, price]
  B -->|Book truck| L[Live trip<br/>finding a truck, then the truck on the map]
  L -->|Share tracking link| T[Tracking page<br/>for the receiver, no sign-in]
  L -->|View receipt, after delivery| R[Receipt<br/>temperatures, photos, Save PDF]
  B --- TR[Trips<br/>now, upcoming, past]
  TR --> L
  TR --> R
  B --- A[Account<br/>company, usual pickup, payment]
```

## Driver app screens

```mermaid
flowchart LR
  S[Sign in<br/>phone number and a texted code] --> U[Sign up<br/>name, plate, pallets,<br/>licence and truck licence photos]
  U --> W[We are checking your documents<br/>the team approves, the driver gets a text]
  W --> D[Drive<br/>go online, the phone shares GPS]
  D -->|a load near you| O[New load<br/>pay, route, 20 s to accept]
  O -->|Accept| TR[Trip<br/>arrived, loaded, delivered<br/>photo and temperature at each end]
  TR -->|Back to driving| D
  D --- E[Earnings<br/>this week, cash kept, what is owed]
  D --- A[Account<br/>documents, plate, phone]
```

