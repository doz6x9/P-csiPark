# PécsiPark: Data model

Every service owns its data in its own PostgreSQL database ("database per service"). Nothing joins across databases: a service that needs another service's data keeps a copy built from events, or asks over RPC. Schemas are Prisma 8 contracts in each service's `prisma/contract.prisma`.

```mermaid
erDiagram
    CarPark {
        string id PK "e.g. mik-main"
        string name
        string description
        string osmWayId "OpenStreetMap way"
        float lat
        float lon
        string outline "JSON polygon [[lat,lon],...]"
        int capacity
        int occupied
        boolean closed
        datetime updatedAt
    }

    KnownCarPark {
        string id PK "copy of CarPark.id"
        string name
        float lat
        float lon
        int capacity
        int occupied
        boolean closed
        datetime updatedAt
    }
    OccupancySample {
        int id PK
        string carParkId
        int occupied
        int capacity
        int free
        datetime at
    }
    KnownCarPark ||--o{ OccupancySample : "history"

    Watch {
        string id PK "uuid v7"
        string userId
        string carParkId
        string kind "free_again | almost_full"
        datetime createdAt
    }
    Alert {
        string id PK "uuid v7"
        string userId
        string carParkId
        string kind
        string text
        boolean read
        datetime createdAt
    }

    User {
        string id PK "uuid v7"
        string email UK
        string name
        string passwordHash "argon2"
        string role "user | admin"
        datetime createdAt
    }
    Session {
        string id PK "SHA-256 of the cookie token"
        string userId
        datetime expiresAt
        datetime createdAt
    }
    User ||--o{ Session : "signed in with"
    User ||--o{ Watch : "userId (across services)"
    User ||--o{ Alert : "userId (across services)"
```

| Database | Owner | Tables | Notes |
| --- | --- | --- | --- |
| `carpark_db` | Car Park Service | `CarPark` | The source of truth for capacity and occupancy. Seeded from `seed/mik-car-parks.json`. |
| `finder_db` | Finder Service | `KnownCarPark`, `OccupancySample` | `KnownCarPark` is rebuilt from events. Samples are taken at most every 30 s per car park and kept for 7 days; index on `(carParkId, at)`. |
| `alerts_db` | Alerts Service | `Watch`, `Alert` | One watch per user, car park and kind (unique). Index on `(userId, createdAt)` for the alert list. |
| `web_db` | Web gateway | `User`, `Session` | Only the hash of a session token is stored, so a database leak does not leak usable cookies. |

The relations drawn between `User` and `Watch` / `Alert` are logical: the Alerts Service stores the user id it gets from the gateway, without a foreign key into another database.

## The car parks

The five car parks around the MIK building (Boszorkány út 2) come from OpenStreetMap. Capacity is estimated from the outline area (about 25 m² per space, including the driving lanes) and can be corrected on the admin page.

| Id | Name | Capacity | Walk to MIK |
| --- | --- | --- | --- |
| `mik-main` | MIK Main | 39 | ~3 min |
| `mik-east` | MIK East | 32 | ~1 min |
| `mik-north` | MIK North | 24 | ~2 min |
| `mik-south` | MIK South | 12 | ~3 min |
| `jurisics` | Jurisics utca | 49 | ~4 min |

Map data © OpenStreetMap contributors, ODbL.
