BEGIN;
CREATE TABLE players (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 google_subject text UNIQUE NOT NULL,
 display_name text NOT NULL,
 friend_code uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE pets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES players(id),
 name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 24),
 species text NOT NULL CHECK (species IN ('cat','dog','fox','rabbit','hamster','cockatiel','bat')),
 color text NOT NULL,
 born_at timestamptz NOT NULL DEFAULT now(),
 fed_at timestamptz NOT NULL DEFAULT now(),
 watered_at timestamptz NOT NULL DEFAULT now(),
 loved_at timestamptz NOT NULL DEFAULT now(),
 cleaned_at timestamptz NOT NULL DEFAULT now(),
 sick_since timestamptz,
 cold_since timestamptz,
 blanket boolean NOT NULL DEFAULT false,
 died_at timestamptz,
 coins integer NOT NULL DEFAULT 100 CHECK (coins >= 0)
);
CREATE UNIQUE INDEX one_living_pet ON pets(owner_id) WHERE died_at IS NULL;
CREATE TABLE friendships (
 requester uuid NOT NULL REFERENCES players(id),
 recipient uuid NOT NULL REFERENCES players(id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(requester,recipient),
 CHECK(requester <> recipient)
);
CREATE UNIQUE INDEX friendship_pair ON friendships(least(requester,recipient),greatest(requester,recipient));
CREATE TABLE visits (
 visitor_id uuid PRIMARY KEY REFERENCES players(id),
 host_id uuid NOT NULL REFERENCES players(id),
 started_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now() + interval '90 seconds',
 CHECK(visitor_id <> host_id)
);
CREATE TABLE care_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 pet_id uuid NOT NULL REFERENCES pets(id),
 actor_id uuid NOT NULL REFERENCES players(id),
 action text NOT NULL CHECK(action IN ('food','water','love','clean','medicine','blanket','play')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX care_pet_time ON care_events(pet_id,created_at DESC);
CREATE TABLE waste (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 pet_id uuid NOT NULL REFERENCES pets(id),
 kind text NOT NULL CHECK(kind IN ('pee','poop')),
 created_at timestamptz NOT NULL DEFAULT now(),
 cleaned_at timestamptz
);
COMMIT;
-- Apply once to a dedicated database. Server-side authorization is required
-- before exposing any operation. Never expose database credentials to clients.
