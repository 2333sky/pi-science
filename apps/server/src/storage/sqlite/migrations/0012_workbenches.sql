CREATE TABLE scientific_workbenches (
 project_id TEXT NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
 id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision > 0),
 spec_json TEXT NOT NULL CHECK(length(CAST(spec_json AS BLOB)) <= 262144),
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(project_id,id)
);
CREATE TABLE workbench_requests (
 project_id TEXT NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
 request_id TEXT NOT NULL,
 digest TEXT NOT NULL,
 revision INTEGER NOT NULL,
 PRIMARY KEY(project_id,request_id)
);
