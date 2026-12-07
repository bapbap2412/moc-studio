-- TiDB only. Run once after 009_validate_integrity.sql and before 010_enforce_integrity.sql.
-- This is a persistent cluster setting; run with a TiDB account allowed to change global variables.
SET GLOBAL tidb_enable_check_constraint = ON;

SELECT @@GLOBAL.tidb_enable_check_constraint AS check_constraints_enabled;
