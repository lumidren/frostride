# Flows

## Trip lifecycle

```mermaid
stateDiagram-v2
  [*] --> scheduled: booked for later
  [*] --> searching: booked for now
  scheduled --> searching: 90 min before pickup
  searching --> accepted: a driver accepts (first wins)
  searching --> expired: nobody accepts in 10 min
  accepted --> at_pickup: driver taps Arrived (within 3 km)
  at_pickup --> on_road: Loaded, with photo and temperature
  on_road --> delivered: Delivered, with photo, temperature and cash if any
  accepted --> searching: driver drops the trip
  at_pickup --> searching: driver drops the trip
  scheduled --> cancelled: shipper or team
  searching --> cancelled: shipper or team
  accepted --> cancelled: shipper or team
  at_pickup --> cancelled: shipper or team
  on_road --> cancelled: team only
  delivered --> [*]
  cancelled --> [*]
  expired --> [*]
```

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
  API->>API: limits: 1 per 45 s and 6 per hour per phone, 20 per hour per IP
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
  T[Load is searching] --> X{Searching for more than 10 min?}
  X -->|yes| E[Mark expired, text shipper]
  X -->|no| O{An offer still open?}
  O -->|yes| W[Wait]
  O -->|no| C[Candidates: approved, online, GPS in last 2 min,<br/>no active trip, no open offer elsewhere,<br/>truck holds the pallets, within 80 km,<br/>has not declined, not offered in the last minute]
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
