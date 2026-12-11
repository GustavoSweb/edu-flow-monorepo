import pg from "pg";

const { EDUFLOW_PRIVACY_BASELINE_URL: baselineUrl, EDUFLOW_PRIVACY_RESTORE_URL: restoreUrl } = process.env;
if (!baselineUrl || !restoreUrl || baselineUrl === restoreUrl) {
  throw new Error("Informe a base de referência pós-exclusão e uma restauração isolada.");
}

const options = { connectionTimeoutMillis: 5000, statement_timeout: 30000 };
const baseline = new pg.Client({ ...options, connectionString: baselineUrl });
const restore = new pg.Client({ ...options, connectionString: restoreUrl });
try {
  await Promise.all([baseline.connect(), restore.connect()]);
  const result = await baseline.query(`
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'erased_at', erased_at)), '[]') AS users
    FROM users WHERE erased_at IS NOT NULL
  `);
  const clearedTasks = await baseline.query(`
    SELECT COALESCE(array_agg(id), ARRAY[]::uuid[]) AS ids
    FROM privacy_retention_tasks WHERE outcome IN ('DISCARDED', 'NOT_FOUND')
  `);
  const { rows: [unsafe] } = await restore.query(`
    SELECT
      (SELECT count(*)::int
       FROM jsonb_to_recordset($1::jsonb) AS cutoff(id uuid, erased_at timestamptz)
       JOIN users u USING (id)
       WHERE u.erased_at IS DISTINCT FROM cutoff.erased_at OR u.blocked_at IS NULL
         OR EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id)) AS accounts,
      (SELECT count(*)::int FROM privacy_retention_tasks t
       WHERE t.id = ANY($2::uuid[]) AND cardinality(t."references") > 0) AS provider_references
  `, [JSON.stringify(result.rows[0].users), clearedTasks.rows[0].ids]);
  if (unsafe.accounts || unsafe.provider_references) {
    throw new Error(`Restauração bloqueada. Contas reintroduzidas: ${unsafe.accounts}. Referências externas reintroduzidas: ${unsafe.provider_references}.`);
  }
  console.log("Nenhuma conta excluída ou referência externa descartada foi reintroduzida segundo a base de referência.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([baseline.end(), restore.end()]);
}
