export const ACL_SQL_FRAGMENT = `(d.visibility = 'company' OR d.owner_team_id = $TEAM)`;

export function assertSqlHasAcl(sql: string): void {
  if (!sql.includes('d.visibility =') || !sql.includes('d.owner_team_id')) {
    throw new Error('SQL query missing ACL predicate');
  }
}