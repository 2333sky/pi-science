-- Retain only input authorization, not old layouts or viewer state.
CREATE TABLE workbench_snapshot_inputs (
 project_id TEXT NOT NULL,
 board_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 path TEXT NOT NULL,
 sha256 TEXT NOT NULL,
 PRIMARY KEY (project_id,board_id,revision,path,sha256),
 FOREIGN KEY (project_id,board_id) REFERENCES scientific_workbenches(project_id,id) ON DELETE CASCADE
);
INSERT OR IGNORE INTO workbench_snapshot_inputs
SELECT b.project_id,b.id,b.revision,json_extract(s.value,'$.path'),json_extract(s.value,'$.sha256')
FROM scientific_workbenches b, json_each(b.spec_json,'$.panels') p, json_each(p.value) s
WHERE s.key IN ('source','density','mapping') AND s.type='object'
AND json_extract(s.value,'$.binding')='snapshot';
