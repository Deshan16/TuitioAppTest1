-- Minutes a teacher added on top of the class duration.
ALTER TABLE session ADD COLUMN extra_minutes smallint NOT NULL DEFAULT 0 CHECK (extra_minutes >= 0);

CREATE TABLE setting (key text PRIMARY KEY, value text NOT NULL);
INSERT INTO setting VALUES ('auto_end', 'false');
